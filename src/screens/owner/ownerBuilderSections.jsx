// Phase 3: hiring a builder for one project. Ports of the web
//   OwnerContractorsSection  -> FindBuildersSection
//   OwnerRequestsSection     -> RequestsSection
//   ProjectDetailPanel's "assignedBuilders" view -> AssignBuilderSection
// plus useBuilderHiring(), the request list and handlers the web keeps in
// OwnerDashboard, scoped here to the open project.
//
// The rules are the server's and the web's:
//   - Accepting a request only shortlists the builder; Assign appoints them,
//     and Negotiate opens an offer instead. The builder then confirms.
//   - One live award per project; nothing can be assigned, negotiated or
//     cancelled once the project has started.
//   - A builder's phone stays hidden until the request is accepted.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { View, Text, Pressable, Alert } from 'react-native'
import { Image } from 'expo-image'
import { ArrowRight, BadgeCheck, Briefcase, Check, ChevronUp, CircleCheck, Eye, MapPin, Sparkles, Star, UserCheck, X } from 'lucide-react-native'
import { Panel, PanelState } from '../../components/DashboardShell'
import { FormNotice, SelectField } from '../../components/form'
import { toast, ToastMessage } from '../../components/Toast'
import StatusPill from '../../components/StatusPill'
import Dialog, { DialogButton, DialogRow } from '../../components/Dialog'
import { useLanguage } from '../../i18n/LanguageContext'
import { useResponsive } from '../../hooks/useResponsive'
import { useProfileGate } from '../../hooks/useProfileGate'
import { useLiveVersion } from '../../hooks/useLiveRefresh'
import {
  acceptProjectRequest, assignProjectToContractor, cancelAward, fetchIncomingRequests, fetchProjectAward, negotiateQuotation,
  rejectProjectRequest, sendProjectRequest, withdrawProjectRequest,
} from '../../api/requests'
import { fetchNearbyContractors } from '../../api/projects'
import { SERVICE_OPTION_KEYS, optionLabel } from '../../i18n/optionKeys'
import { requestTypeLabel as sharedRequestTypeLabel } from '../../utils/roleLabels'
import { userAvatarSource } from '../../utils/avatars'
import { userCountry } from '../../utils/countryConfig'
import { COLORS } from '../../theme/tokens'
import { apiDetail, builderIdOnRequest, buildingTypeText, constructionTypeText, money } from './ownerHelpers'
import AwardPanel, { NegotiateDialog } from './AwardPanel'
import { FLOW_TONES, flowStyles, findBuilderRequest, hasAssignmentFlow, OWNER_BUILDER_REQUEST_TYPES, requestFlowStatus, useRequestAwards } from './requestAwards'
import { createStyles } from '../../theme/createStyles'

const SENDER_ROLE_KEYS = {
  OWNER: 'role.owner',
  CONTRACTOR: 'role.contractor',
  SUPPLIER: 'role.supplier',
  ENGINEER: 'role.engineer',
}

export function requestTypeLabel(requestType, t, td) {
  const mapped = {
    CONTRACTOR_TO_OWNER: t('dash.common.builderRequest'),
    OWNER_TO_CONTRACTOR: t('dash.common.builderRequest'),
    OWNER_TO_SUPPLIER: t('dash.common.supplierRequest'),
    SUPPLIER_TO_OWNER: t('dash.common.supplierRequest'),
    OWNER_TO_ENGINEER: t('ui.owner.engineerRequest'),
  }[requestType]
  if (mapped) return mapped
  if (!requestType) return t('dash.common.request')
  const shared = sharedRequestTypeLabel(requestType, t)
  if (shared && shared !== requestType) return shared
  const spelled = String(requestType).replace(/_/g, ' ').toLowerCase()
  const readable = spelled.charAt(0).toUpperCase() + spelled.slice(1)
  return td ? td(readable) : readable
}

function FlowPill({ flow, t }) {
  const tone = FLOW_TONES[flow.tone]
  return (
    <View style={[styles.view, flowStyles[tone.box], { gap: 4 }]}>
      {flow.actionRequired ? <View style={styles.view2} /> : null}
      <Text style={[styles.text, flowStyles[tone.text], { fontSize: 10 }]}>{t(flow.key)}</Text>
    </View>
  )
}

function SmallButton({ label, icon: Icon, onPress, look = 'primary', disabled = false, style }) {
  const looks = {
    primary: { box: 'tone', text: 'tone2', icon: '#ffffff' },
    outline: { box: 'tone3', text: 'tone4', icon: COLORS.graphite },
    danger: { box: 'tone5', text: 'tone6', icon: '#dc2626' },
  }
  const { box, text, icon } = looks[look]
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[styles.pressable, styles[box], disabled ? styles.pressable2 : null, [{ gap: 5 }, style]]}
    >
      {Icon ? <Icon size={13} color={icon} /> : null}
      <Text style={[styles.text2, styles[text], { fontSize: 12 }]}>{label}</Text>
    </Pressable>
  )
}

/**
 * The open project's requests and every hiring action, as the web dashboard
 * keeps them. Accept and Send need a complete profile (the server refuses
 * them otherwise); each action reloads the requests and the project.
 */
export function useBuilderHiring(project, reloadProject) {
  const { t } = useLanguage()
  const { requireCompleteProfile } = useProfileGate()
  const [requestList, setRequestList] = useState([])
  const [requestsLoading, setRequestsLoading] = useState(true)
  // An assign refusal, shown as a toast by the Assign section. Kept in state so
  // it appears after the confirmation dialog has closed (a toast sent while the
  // dialog is open would close with it); `id` repeats a repeated refusal.
  const [assignMessage, setAssignMessage] = useState({ text: '', id: 0 })
  const [sendingReceiverId, setSendingReceiverId] = useState(null)
  const [assigningRequestId, setAssigningRequestId] = useState(null)
  const projectId = project?.id

  const reloadRequests = useCallback(async () => {
    try {
      const list = await fetchIncomingRequests()
      // Strictly this project's own requests, as on the web.
      setRequestList((Array.isArray(list) ? list : []).filter((request) => String(request.project_id) === String(projectId)))
    } catch {
      setRequestList([])
    } finally {
      setRequestsLoading(false)
    }
  }, [projectId])

  useEffect(() => { if (projectId) reloadRequests() }, [projectId, reloadRequests])

  const refreshAll = useCallback(async () => {
    await Promise.all([reloadRequests(), reloadProject?.()])
  }, [reloadRequests, reloadProject])

  const decisionError = (error, fallbackKey) => {
    const detail = error?.response?.data?.detail
    return typeof detail === 'string' && detail ? detail : t(fallbackKey)
  }

  const acceptRequest = async (requestId) => {
    if (requireCompleteProfile(() => acceptRequest(requestId))) return
    try {
      await acceptProjectRequest(requestId)
    } catch (error) {
      toast.error(decisionError(error, 'dash.err.acceptRequest'))
    }
    // Refreshed either way, so a request answered elsewhere shows its real state.
    refreshAll()
  }

  const rejectRequest = (requestId) => {
    Alert.alert(t('dash.common.reject'), '', [
      { text: t('dash.common.cancel'), style: 'cancel' },
      {
        text: t('dash.common.reject'),
        style: 'destructive',
        onPress: async () => {
          try {
            await rejectProjectRequest(requestId)
          } catch (error) {
            toast.error(decisionError(error, 'dash.err.rejectRequest'))
          }
          refreshAll()
        },
      },
    ])
  }

  // The owner's own pending request can be taken back; it stays as Withdrawn.
  const withdrawRequest = async (requestId) => {
    try {
      await withdrawProjectRequest(requestId)
    } catch (error) {
      toast.error(decisionError(error, 'dash.err.withdrawRequest'))
    }
    refreshAll()
  }

  const sendBuilderRequest = async (contractor) => {
    if (requireCompleteProfile(() => sendBuilderRequest(contractor))) return
    setSendingReceiverId(contractor.user_id)
    try {
      await sendProjectRequest({ receiver_id: contractor.user_id, project_id: projectId, request_type: 'OWNER_TO_CONTRACTOR' })
      // No "sent" note: the card itself turns to Request Pending.
      await reloadRequests()
    } catch (error) {
      toast.error(apiDetail(error, t('dash.err.sendBuilderRequest')))
    } finally {
      setSendingReceiverId(null)
    }
  }

  const assignBuilder = async (requestId) => {
    setAssigningRequestId(requestId)
    try {
      const result = await assignProjectToContractor(requestId)
      // No confirmed award yet: the quotation went to the builder to confirm (web).
      if (result?.status === 'awaiting_builder_confirmation') toast.info(t('quote.confirmationRequested'))
      await refreshAll()
    } catch (error) {
      const text = apiDetail(error, t('quote.assignFailed'))
      setAssignMessage((current) => ({ text, id: current.id + 1 }))
    } finally {
      setAssigningRequestId(null)
    }
  }

  // The dialog shows a refusal; the data is reloaded either way.
  const negotiateBuilder = async (requestId, amount, note) => {
    try {
      await negotiateQuotation(requestId, amount, note)
    } finally {
      await refreshAll()
    }
  }

  return {
    requestList,
    requestsLoading,
    reloadRequests,
    refreshAll,
    assignMessage,
    sendingReceiverId,
    assigningRequestId,
    acceptRequest,
    rejectRequest,
    withdrawRequest,
    sendBuilderRequest,
    assignBuilder,
    negotiateBuilder,
  }
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

function RequestDetails({ request, project, awards, canChoose, onNegotiate, onAwardChanged }) {
  const { t, td } = useLanguage()
  const country = project?.project_country || 'India'
  const tile = (label, value) => (
    <View style={[styles.view3, { flexGrow: 1, flexBasis: '30%' }]}>
      <Text style={[styles.text3, { fontSize: 9.5 }]}>{label}</Text>
      <Text style={[styles.text4, { fontSize: 12 }]}>{value}</Text>
    </View>
  )
  const detail = (label, value) => (
    <View style={{ flexBasis: '47%', flexGrow: 1 }}>
      <Text style={[styles.text5, { fontSize: 11 }]}>{label}</Text>
      <Text style={[styles.text6, { fontSize: 12.5 }]}>{value || '—'}</Text>
    </View>
  )
  return (
    <View style={[styles.view4, { gap: 10 }]}>
      <View style={styles.view5}>
        <View style={[styles.view6, { gap: 10 }]}>
          <Image source={userAvatarSource(request)} style={{ width: 44, height: 44, borderRadius: 12 }} contentFit="cover" />
          <View style={styles.view7}>
            <Text style={[styles.text7, { fontSize: 15 }]} numberOfLines={1}>{td(request.sender_name)}</Text>
            <Text style={[styles.text8, { fontSize: 11.5 }]}>
              {SENDER_ROLE_KEYS[request.sender_role] ? t(SENDER_ROLE_KEYS[request.sender_role]) : td(request.sender_role)}
            </Text>
            {request.profile_about ? (
              <Text style={[styles.text9, { fontSize: 11.5, lineHeight: 16 }]} numberOfLines={2}>{td(request.profile_about)}</Text>
            ) : null}
          </View>
        </View>
        <View style={[styles.view8, { gap: 8 }]}>
          {tile(t('dash.common.rating'), String(request.profile_rating || 0))}
          {tile(t('dash.common.pincode'), request.profile_pincode || request.sender_pincode || '—')}
          {/* The phone is shared only once the request is accepted. */}
          {tile(t('dash.common.phone'), request.status === 'accepted' ? request.profile_phone || '—' : t('dash.common.lockedUntilAccepted'))}
        </View>
      </View>

      <View style={styles.view5}>
        <Text style={[styles.text3, { fontSize: 10, letterSpacing: 1.2 }]}>{t('dash.common.requestDetails')}</Text>
        <View style={[styles.view9, { rowGap: 8, columnGap: 10 }]}>
          {detail(t('dash.common.type'), requestTypeLabel(request.request_type, t, td))}
          {detail(t('dash.common.construction'), constructionTypeText(request.construction_type, t))}
          {detail(t('dash.common.building'), buildingTypeText(request.building_type, t))}
          {detail(t('dash.common.budget'), Number(request.budget || 0) ? money(request.budget, country) : '—')}
          {Number(request.quotation_amount || 0) > 0 ? detail(t('dash.common.quotation'), money(request.quotation_amount, country)) : null}
        </View>
        <View style={styles.view10}>
          {detail(t('dash.common.address'), td(request.project_address || request.sender_address))}
        </View>
      </View>

      {/* A quotation not chosen yet: Negotiate. Assigning is done in the
          project's Assign Builder tab, never here. */}
      {canChoose ? (
        <View style={styles.view5}>
          <View style={[styles.view11, { gap: 10 }]}>
            <View style={styles.view7}>
              <Text style={[styles.text5, { fontSize: 11 }]}>{t('request.flow.builderQuotation')}</Text>
              <Text style={[styles.text6, { fontSize: 13 }]}>{money(request.quotation_amount, country)}</Text>
            </View>
            <View style={styles.view7}>
              <Text style={[styles.text5, { fontSize: 11 }]}>{t('award.negotiateModal.yourBudget')}</Text>
              <Text style={[styles.text6, { fontSize: 13 }]}>
                {Number(project.original_budget ?? project.budget) > 0 ? money(project.original_budget ?? project.budget, country) : t('dash.common.notSet')}
              </Text>
            </View>
          </View>
          <SmallButton label={t('quote.negotiate')} look="outline" onPress={() => onNegotiate(request)} style={{ marginTop: 10 }} />
        </View>
      ) : null}

      {/* The assignment made on this request: the owner's side of the
          negotiation (accept / reject / counter) and cancel. */}
      {hasAssignmentFlow(request) && request.id in awards ? (
        <AwardPanel key={awards[request.id]?.id || 'none'} projectId={request.project_id} requestId={request.id} onChanged={onAwardChanged} />
      ) : null}
    </View>
  )
}

export function RequestsSection({ project, hiring, initialRequestId = null }) {
  const { t, td } = useLanguage()
  const { requestList, requestsLoading, acceptRequest, rejectRequest, withdrawRequest, negotiateBuilder, refreshAll } = hiring
  const [expandedRequestId, setExpandedRequestId] = useState(initialRequestId)
  const [negotiating, setNegotiating] = useState(null)
  const [awards, reloadAwards] = useRequestAwards(requestList)
  const country = project?.project_country || 'India'

  const awardChanged = () => {
    reloadAwards()
    refreshAll()
  }

  // A negotiation not yet assigned holds the project's one live award.
  const liveNegotiation = Object.values(awards).some((award) => award && award.assigned === false && ['negotiating', 'awaiting_builder'].includes(award.status))
  // A quotation the owner can still choose: the rules /project-requests/assign applies.
  const canChooseQuotation = (request) => Boolean(project)
    && hasAssignmentFlow(request)
    && Number(request.quotation_amount || 0) > 0
    && request.id in awards
    && (!awards[request.id] || awards[request.id].phase === 'cancelled')
    && !project.contractor_id
    && !liveNegotiation
    && project.started !== true
    && builderIdOnRequest(request) != null

  const count = requestList.length

  return (
    <Panel
      title={t('ui.requests')}
      action={(
        <View style={styles.view12}>
          <Text style={[styles.text10, { fontSize: 11 }]}>
            {`${count} ${count === 1 ? t('dash.owner.requests.one') : t('dash.owner.requests.many')}`}
          </Text>
        </View>
      )}
    >
      <PanelState
        loading={requestsLoading}
        empty={!count}
        emptyText={`${t('dash.owner.requests.emptyTitle')}. ${t('dash.owner.requests.emptySub')}`}
      >
        {requestList.map((request) => {
          const pending = request.status === 'pending'
          const canAct = pending && !request.is_sender
          const expanded = expandedRequestId === request.id
          const flow = requestFlowStatus(request, awards[request.id], 'owner')
          return (
            <View key={request.id} style={[styles.rqCard, expanded ? styles.rqCardOpen : null]}>
              {/* Who and what, with the quotation on the right. */}
              <View style={styles.rqTop}>
                <Image source={userAvatarSource(request)} style={styles.rqAvatar} contentFit="cover" />
                <View style={styles.fbWho}>
                  <Text style={styles.fbName} numberOfLines={1}>{td(request.sender_name)}</Text>
                  <Text style={styles.fbCompany} numberOfLines={1}>{requestTypeLabel(request.request_type, t, td)}</Text>
                </View>
                {Number(request.quotation_amount || 0) > 0 ? (
                  <View style={styles.rqQuote}>
                    <Text style={styles.rqQuoteLabel}>{t('dash.common.quotation')}</Text>
                    <Text style={styles.rqQuoteAmount}>{money(request.quotation_amount, country)}</Text>
                  </View>
                ) : null}
              </View>

              {/* Status on the left, actions on the right: one line. */}
              <View style={styles.rqBottom}>
                <View style={styles.rqStatus}>
                  {flow ? <FlowPill flow={flow} t={t} /> : <StatusPill status={request.status} />}
                </View>
                <View style={styles.rqActions}>
                  {canAct ? (
                    <>
                      <SmallButton label={t('dash.common.accept')} icon={Check} onPress={() => acceptRequest(request.id)} />
                      <SmallButton label={t('dash.common.reject')} icon={X} look="danger" onPress={() => rejectRequest(request.id)} />
                    </>
                  ) : (
                    <>
                      {pending && request.is_sender ? (
                        <SmallButton label={t('property.action.withdraw')} look="outline" onPress={() => withdrawRequest(request.id)} />
                      ) : null}
                      <SmallButton
                        label={expanded ? t('dash.common.hide') : t('dash.common.view')}
                        icon={expanded ? ChevronUp : Eye}
                        look={flow?.actionRequired && !expanded ? 'primary' : 'outline'}
                        onPress={() => setExpandedRequestId(expanded ? null : request.id)}
                      />
                    </>
                  )}
                </View>
              </View>

              {expanded ? (
                <RequestDetails
                  request={request}
                  project={project}
                  awards={awards}
                  canChoose={canChooseQuotation(request)}
                  onNegotiate={setNegotiating}
                  onAwardChanged={awardChanged}
                />
              ) : null}
            </View>
          )
        })}
      </PanelState>

      <NegotiateDialog
        visible={Boolean(negotiating)}
        quotation={negotiating?.quotation_amount}
        builderName={negotiating?.sender_name}
        budget={project?.original_budget ?? project?.budget}
        country={country}
        onSubmit={async (amount, note) => {
          try {
            await negotiateBuilder(negotiating.id, amount, note)
          } finally {
            reloadAwards()
          }
        }}
        onClose={() => setNegotiating(null)}
      />
    </Panel>
  )
}

// ---------------------------------------------------------------------------
// Find Builders
// ---------------------------------------------------------------------------

const SERVICE_TONES = [
  { box: 'tone7', text: 'tone8' },
  { box: 'tone9', text: 'tone10' },
  { box: 'tone11', text: 'tone12' },
  { box: 'tone13', text: 'tone14' },
]

function ServicePills({ services = [] }) {
  const { t, td } = useLanguage()
  if (!services?.length) return <Text style={[styles.text5, { fontSize: 11 }]}>—</Text>
  const label = (service) => {
    const known = optionLabel(t, SERVICE_OPTION_KEYS, service)
    return known === service ? td(service) : known
  }
  return (
    <View style={[styles.view16, { gap: 4 }]}>
      {services.slice(0, 2).map((service, index) => {
        const tone = SERVICE_TONES[index % SERVICE_TONES.length]
        return (
          <View key={service} style={[styles.view17, styles[tone.box], { maxWidth: '70%' }]}>
            <Text style={[styles.text12, styles[tone.text], { fontSize: 10 }]} numberOfLines={1}>{label(service)}</Text>
          </View>
        )
      })}
      {services.length > 2 ? (
        <View style={styles.view18}>
          <Text style={[styles.text13, { fontSize: 10 }]}>{`+${services.length - 2}`}</Text>
        </View>
      ) : null}
    </View>
  )
}

// A builder who joined within this window (2 days) is marked "Newly joined".
const NEWLY_JOINED_MS = 2 * 24 * 60 * 60 * 1000

export function FindBuildersSection({ project, user, hiring, onViewProfile }) {
  const { t, td } = useLanguage()
  const { columns } = useResponsive()
  const { requestList, sendingReceiverId, sendBuilderRequest, acceptRequest, rejectRequest } = hiring
  const [contractors, setContractors] = useState([])
  const [loading, setLoading] = useState(true)
  const [awards] = useRequestAwards(requestList)

  // Builder discovery is read for this project's site.
  const sitePincode = project.pincode || user?.pincode
  const siteCountry = project.project_country || userCountry(user)
  useEffect(() => {
    let alive = true
    setLoading(true)
    fetchNearbyContractors(sitePincode, siteCountry, project.id)
      .then((list) => { if (alive) setContractors(Array.isArray(list) ? list : []) })
      .catch(() => { if (alive) setContractors([]) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [sitePincode, siteCountry, project.id])

  // A project with an assigned builder cannot take another: every OTHER card is disabled.
  const assignedBuilderId = project?.contractor_id
  const builderAlreadyAssigned = Boolean(assignedBuilderId)
  const cardWidth = columns > 1 ? `${(100 - (columns - 1) * 2) / columns}%` : '100%'

  const renderBuilder = (contractor) => {
    const sending = sendingReceiverId === contractor.user_id
    const builderName = td(contractor.name || contractor.company_name) || t('role.builder')
    const companyName = contractor.company_name && td(contractor.company_name) !== builderName ? td(contractor.company_name) : ''
    // User ids are UUIDs: compared as strings.
    const isAssignedBuilder = builderAlreadyAssigned && String(contractor.user_id) === String(assignedBuilderId)
    const unavailable = builderAlreadyAssigned && !isAssignedBuilder
    // The request already between the owner and THIS builder for THIS project,
    // matched in both directions, so the card never offers a duplicate.
    const existingRequest = findBuilderRequest(requestList, contractor.user_id, project.id)
    const requestStatus = existingRequest?.status || 'none'
    const award = existingRequest ? awards[existingRequest.id] : null
    const flow = requestStatus === 'accepted' ? requestFlowStatus(existingRequest, award, 'owner') : null
    // A builder who wrote to the owner first: the owner answers here.
    const incomingPendingRequest = requestStatus === 'pending'
      ? requestList.find((request) => (
        OWNER_BUILDER_REQUEST_TYPES.includes(request.request_type)
        && request.status === 'pending'
        && request.is_receiver
        && String(request.sender_id) === String(contractor.user_id)
      ))
      : null
    const newlyJoined = contractor.joined_at && Date.now() - new Date(contractor.joined_at).getTime() <= NEWLY_JOINED_MS

    let action
    if (unavailable) {
      action = <SmallButton label={t('dash.common.sendRequest')} icon={ArrowRight} disabled />
    } else if (requestStatus === 'accepted') {
      const tone = flow ? FLOW_TONES[flow.tone] : FLOW_TONES.confirmed
      action = (
        <View style={[styles.view19, flowStyles[tone.box]]}>
          <Text style={[styles.text2, flowStyles[tone.text], { fontSize: 11.5 }]} numberOfLines={1}>{flow ? t(flow.key) : t('dash.common.accepted')}</Text>
        </View>
      )
    } else if (incomingPendingRequest) {
      action = (
        <View style={[styles.view11, { gap: 6 }]}>
          <SmallButton label={t('dash.common.accept')} icon={Check} onPress={() => acceptRequest(incomingPendingRequest.id)} style={{ flex: 1 }} />
          <SmallButton label={t('dash.common.reject')} icon={X} look="danger" onPress={() => rejectRequest(incomingPendingRequest.id)} style={{ flex: 1 }} />
        </View>
      )
    } else if (requestStatus === 'pending') {
      action = (
        <View style={[styles.view20, { gap: 5 }]}>
          <View style={styles.view21} />
          <Text style={[styles.text15, { fontSize: 11.5 }]}>{t('dash.common.requestPending')}</Text>
        </View>
      )
    } else {
      // After a rejected or withdrawn request a new one may be sent.
      action = (
        <SmallButton
          label={sending ? t('dash.common.sending') : t('dash.common.sendRequest')}
          icon={ArrowRight}
          onPress={() => sendBuilderRequest(contractor)}
          disabled={sending}
        />
      )
    }

    const rating = Number(contractor.rating || 0)
    return (
      <Pressable
        key={contractor.id || contractor.user_id}
        onPress={() => !unavailable && onViewProfile(contractor)}
        disabled={unavailable}
        style={({ pressed }) => [
          styles.fbCard,
          isAssignedBuilder ? styles.fbCardAssigned : null,
          unavailable ? styles.fbCardOff : null,
          pressed && !unavailable ? styles.fbCardPressed : null,
          { width: cardWidth },
        ]}
      >
        {isAssignedBuilder ? (
          <View style={styles.fbAssignedTag}>
            <BadgeCheck size={12} color="#ffffff" />
            <Text style={styles.fbAssignedTagText}>{t('quote.assigned')}</Text>
          </View>
        ) : null}

        {/* One row: photo, then name, badges and the facts in one line. */}
        <View style={styles.fbTop}>
          <Image source={userAvatarSource(contractor, 'CONTRACTOR')} style={styles.fbAvatar} contentFit="cover" />
          <View style={styles.fbWho}>
            <View style={styles.fbNameRow}>
              <Text style={styles.fbName} numberOfLines={1}>{builderName}</Text>
              {contractor.is_verified === true ? <BadgeCheck size={15} color={COLORS.brand[600]} /> : null}
              {newlyJoined ? (
                <View style={styles.fbNew}>
                  <Sparkles size={9} color="#047857" />
                  <Text style={styles.fbNewText}>{t('dash.owner.contractors.newlyJoined')}</Text>
                </View>
              ) : null}
            </View>
            {companyName ? <Text style={styles.fbCompany} numberOfLines={1}>{companyName}</Text> : null}
            <View style={styles.fbFacts}>
              <View style={styles.fbFact} accessibilityLabel={t('dash.owner.contractors.colRating')}>
                <Star size={12} color="#f59e0b" fill={rating > 0 ? '#f59e0b' : 'transparent'} />
                <Text style={styles.fbFactText}>
                  {rating > 0 ? `${rating.toFixed(1)} (${Number(contractor.review_count || 0)})` : t('dash.common.new')}
                </Text>
              </View>
              <View style={styles.fbFact} accessibilityLabel={t('dash.owner.contractors.colExperience')}>
                <Briefcase size={12} color={COLORS.slate[500]} />
                <Text style={styles.fbFactText}>{t('dash.owner.contractors.yearsShort', { n: Number(contractor.experience_years || 0) })}</Text>
              </View>
              <View style={styles.fbFact} accessibilityLabel={t('dash.owner.contractors.colCompleted')}>
                <CircleCheck size={12} color={COLORS.slate[500]} />
                <Text style={styles.fbFactText}>{`${Number(contractor.completed_projects || 0)} ${t('ui.projects')}`}</Text>
              </View>
            </View>
          </View>
        </View>

        {contractor.services_offered?.length ? (
          <View style={styles.fbServices}>
            <ServicePills services={contractor.services_offered} />
          </View>
        ) : null}

        <View style={styles.fbActions}>
          <View style={styles.fbActionMain}>{action}</View>
          <SmallButton label={t('dash.owner.contractors.view')} icon={Eye} look="outline" onPress={() => onViewProfile(contractor)} disabled={unavailable} />
        </View>
      </Pressable>
    )
  }

  // The assigned builder first; the rest after it.
  const ordered = builderAlreadyAssigned
    ? [...contractors].sort((a, b) => (String(b.user_id) === String(assignedBuilderId)) - (String(a.user_id) === String(assignedBuilderId)))
    : contractors

  return (
    <Panel title={t('dash.owner.contractors.title')}>
      <View style={styles.fbHead}>
        <View style={styles.fbPin}>
          <MapPin size={12} color={COLORS.brand[700]} />
          <Text style={styles.fbPinText}>
            {t('dash.owner.contractors.pincodeLabel', { pincode: sitePincode || t('dash.common.notSet') })}
          </Text>
        </View>
        {!loading && contractors.length ? (
          <Text style={styles.fbCount}>
            {contractors.length === 1
              ? t('dash.owner.contractors.inAreaOne', { count: contractors.length })
              : t('dash.owner.contractors.inAreaMany', { count: contractors.length })}
          </Text>
        ) : null}
      </View>
      {builderAlreadyAssigned ? (
        <View style={styles.fbNotice}>
          <UserCheck size={14} color={COLORS.brand[700]} />
          <Text style={styles.fbNoticeText}>{t('dash.owner.contractors.builderAssignedNote')}</Text>
        </View>
      ) : null}
      <PanelState
        loading={loading}
        empty={!contractors.length}
        emptyText={`${t('dash.owner.contractors.emptyTitle')}. ${t('dash.owner.contractors.emptySub')}`}
      >
        <View style={styles.view30}>{ordered.map(renderBuilder)}</View>
      </PanelState>
    </Panel>
  )
}

// ---------------------------------------------------------------------------
// Assign Builder
// ---------------------------------------------------------------------------

export function AssignBuilderSection({ project, hiring }) {
  const { t, td } = useLanguage()
  const { requestList, assignMessage, assigningRequestId, assignBuilder, refreshAll } = hiring
  const [declinedRequestIds, setDeclinedRequestIds] = useState([])
  const [currentAward, setCurrentAward] = useState(null)
  const [panelVersion, setPanelVersion] = useState(0)
  // The quotation picked in the builder picker (its request id).
  const [selectedQuotationId, setSelectedQuotationId] = useState('')
  const [assignTarget, setAssignTarget] = useState(null)
  const [assignBusy, setAssignBusy] = useState(false)
  // Unassign: the owner's cancel (/awards/{id}/cancel) on the assigned builder's
  // award. The server refuses it once work is recorded or the builder has
  // assigned a Site Engineer, and says which in `unassign_blocked`.
  const [unassignOpen, setUnassignOpen] = useState(false)
  const [unassignBusy, setUnassignBusy] = useState(false)
  // Shown as a toast once the dialog has closed; `id` repeats a repeated refusal.
  const [unassignError, setUnassignError] = useState({ text: '', id: 0 })
  const liveVersion = useLiveVersion()
  // Every accepted quotation on THIS project, whichever side opened it.
  const quotations = useMemo(() => requestList.filter((request) => (
    OWNER_BUILDER_REQUEST_TYPES.includes(request.request_type)
    && request.status === 'accepted'
    && Number(request.quotation_amount || 0) > 0
  )), [requestList])
  // The project's current award and the quotations whose builder declined it.
  useEffect(() => {
    let alive = true
    fetchProjectAward(project.id)
      .then((response) => {
        if (!alive) return
        setDeclinedRequestIds(response?.declined_request_ids || [])
        setCurrentAward(response?.award || null)
      })
      .catch(() => { if (alive) setCurrentAward(null) })
    return () => { alive = false }
  }, [project.id, project.contractor_id, panelVersion, requestList, liveVersion])

  // An award not yet assigned (negotiating, waiting on the builder, or
  // confirmed) holds the project's one live award: other builders wait.
  const liveNegotiation = currentAward && currentAward.assigned === false && ['negotiating', 'awaiting_builder', 'confirmed'].includes(currentAward.status)
    ? currentAward
    : null
  // The picker, as on the web: one entry per builder, declined builders left
  // out. With no live award a choice is sent for the builder's confirmation;
  // a builder is assignable only once the server offers 'assign'.
  const builderChoices = []
  const seenBuilderIds = new Set()
  const orderedQuotations = liveNegotiation
    ? [...quotations].sort((a, b) => (b.id === liveNegotiation.request_id) - (a.id === liveNegotiation.request_id))
    : quotations
  for (const quotation of orderedQuotations) {
    const builderId = builderIdOnRequest(quotation)
    if (builderId == null || seenBuilderIds.has(builderId) || declinedRequestIds.includes(quotation.id)) continue
    seenBuilderIds.add(builderId)
    const negotiatingThis = liveNegotiation?.request_id === quotation.id
    const canAssign = negotiatingThis && (liveNegotiation.actions || []).includes('assign')
    const disabled = negotiatingThis ? !canAssign : Boolean(liveNegotiation)
    const noteKey = !negotiatingThis || canAssign
      ? null
      : liveNegotiation.status === 'confirmed'
        ? 'quote.builderConfirmedOption'
        : liveNegotiation.status === 'negotiating' ? 'quote.inNegotiation' : 'quote.waitingConfirmation'
    builderChoices.push({ quotation, disabled, noteKey, mode: canAssign ? 'assign' : 'request' })
  }
  const selectedChoice = builderChoices.find((choice) => String(choice.quotation.id) === selectedQuotationId && !choice.disabled) || null
  const assignedAward = currentAward && currentAward.assigned ? currentAward : null
  const canUnassign = Boolean(assignedAward) && ['unassign', 'cancel'].some((action) => (assignedAward.actions || []).includes(action))
  const unassignBlocked = assignedAward?.unassign_blocked || null
  const unassignBlockedText = unassignBlocked ? t(unassignBlocked === 'engineer' ? 'quote.unassignBlockedEngineer' : 'quote.unassignBlockedWork') : ''
  const assignedBuilderName = project.contractor_id
    ? (quotations.find((quotation) => builderIdOnRequest(quotation) === project.contractor_id)?.sender_name || currentAward?.builder_name || '')
    : ''
  const workStarted = project.work_started === true
  const actionLabel = (choice) => t(choice?.mode === 'request' ? 'quote.requestConfirmation' : 'quote.assignBuilder')

  return (
    <Panel title={t('quote.assignBuilder')}>
      {project.contractor_id ? (
        <>
          <View style={styles.assignedBox}>
            <Text style={[styles.text23, { fontSize: 13 }]}>
              {`${t('award.builder')}: `}
              <Text style={styles.text6}>{td(assignedBuilderName) || t('dash.common.notSet')}</Text>
            </Text>
            <View style={[styles.view35, { gap: 8, alignItems: 'center' }]}>
              <View style={[styles.view36, { gap: 5 }]}>
                <View style={styles.view32} />
                <Text style={[styles.text21, { fontSize: 11.5 }]}>{t('quote.builderAssigned')}</Text>
              </View>
              {canUnassign ? (
                <SmallButton
                  label={t('quote.unassign')}
                  look="danger"
                  disabled={Boolean(unassignBlocked) || unassignBusy}
                  onPress={() => setUnassignOpen(true)}
                />
              ) : null}
            </View>
          </View>
          {canUnassign && unassignBlocked ? (
            <Text style={[styles.text26, { fontSize: 12 }]}>{unassignBlockedText}</Text>
          ) : null}
        </>
      ) : builderChoices.length === 0 ? (
        <Text style={[styles.text23, { fontSize: 12.5 }]}>{t('quote.noneYet')}</Text>
      ) : (
        <>
          {/* The planned start date has arrived but no work is recorded:
              assigning is still allowed, with this warning. */}
          {!workStarted && ['today', 'passed'].includes(project.planned_start_notice) ? (
            <FormNotice
              message={t(project.planned_start_notice === 'today' ? 'quote.plannedStartToday' : 'quote.plannedStartPassed')}
              tone="warning"
              style={{ marginBottom: 10 }}
            />
          ) : null}
          <SelectField
            value={selectedChoice ? String(selectedChoice.quotation.id) : ''}
            onChange={setSelectedQuotationId}
            placeholder={t('site.contact.f.select')}
            disabled={assignBusy || workStarted}
            options={builderChoices.map(({ quotation, disabled, noteKey }) => ({
              value: String(quotation.id),
              label: `${td(quotation.sender_name)}${noteKey ? ` (${t(noteKey)})` : ''}`,
              disabled,
            }))}
            containerStyle={{ marginBottom: 10 }}
          />
          <SmallButton
            label={actionLabel(selectedChoice)}
            disabled={!selectedChoice || assignBusy || workStarted || assigningRequestId != null}
            onPress={() => setAssignTarget(selectedChoice)}
          />
          {liveNegotiation?.status === 'awaiting_builder' ? (
            <FormNotice
              message={`${td(liveNegotiation.builder_name)}: ${t('quote.waitingConfirmation')}`}
              tone="warning"
              style={{ marginTop: 10 }}
            />
          ) : null}
          {liveNegotiation && builderChoices.some(({ quotation }) => quotation.id !== liveNegotiation.request_id) ? (
            <Text style={[styles.text26, { fontSize: 12 }]}>
              {t('quote.negotiationActive', { name: td(liveNegotiation.builder_name) })}
            </Text>
          ) : null}
        </>
      )}

      <ToastMessage tone="error" text={assignMessage.text} id={assignMessage.id} />
      <ToastMessage tone="error" text={unassignError.text} id={unassignError.id} />

      {/* Request confirmation / Assign — the existing /project-requests/assign, confirmed first. */}
      <Dialog
        visible={Boolean(assignTarget)}
        busy={assignBusy}
        onClose={() => setAssignTarget(null)}
        title={actionLabel(assignTarget)}
        footer={(
          <>
            <DialogButton look="secondary" label={t('award.dialog.back')} onPress={() => setAssignTarget(null)} disabled={assignBusy} />
            <DialogButton
              label={actionLabel(assignTarget)}
              disabled={assignBusy}
              onPress={async () => {
                if (assignBusy) return
                setAssignBusy(true)
                try {
                  await assignBuilder(assignTarget.quotation.id)
                } finally {
                  setAssignBusy(false)
                  setAssignTarget(null)
                  setSelectedQuotationId('')
                  setPanelVersion((version) => version + 1)
                }
              }}
            />
          </>
        )}
      >
        {assignTarget ? (
          <>
            <View style={styles.view4}>
              <DialogRow label={t('award.builder')} value={td(assignTarget.quotation.sender_name)} />
              <DialogRow label={t('award.project')} value={td(project.title)} />
            </View>
            {assignTarget.mode === 'request' ? (
              <Text style={[styles.text27, { fontSize: 13, lineHeight: 19 }]}>
                {t('quote.requestConfirmationBody', { name: td(assignTarget.quotation.sender_name) })}
              </Text>
            ) : null}
          </>
        ) : null}
      </Dialog>

      <Dialog
        visible={unassignOpen && Boolean(currentAward)}
        busy={unassignBusy}
        onClose={() => setUnassignOpen(false)}
        title={t('quote.unassignTitle')}
        footer={(
          <>
            <DialogButton look="secondary" label={t('award.dialog.back')} onPress={() => setUnassignOpen(false)} disabled={unassignBusy} />
            <DialogButton
              label={t('quote.unassign')}
              look="danger"
              disabled={unassignBusy}
              onPress={async () => {
                if (unassignBusy) return
                setUnassignBusy(true)
                try {
                  await cancelAward(currentAward.id)
                } catch (error) {
                  const detail = error?.response?.data?.detail
                  const text = typeof detail === 'string' ? detail : detail?.message || t('quote.unassignFailed')
                  setUnassignError((current) => ({ text, id: current.id + 1 }))
                } finally {
                  setUnassignBusy(false)
                  setUnassignOpen(false)
                  // Either way, show the project as it now stands.
                  await refreshAll?.()
                  setPanelVersion((version) => version + 1)
                }
              }}
            />
          </>
        )}
      >
        <View style={styles.view4}>
          <DialogRow label={t('award.builder')} value={td(assignedBuilderName)} />
          <DialogRow label={t('award.project')} value={td(project.title)} />
        </View>
        <Text style={[styles.text27, { fontSize: 13, lineHeight: 19 }]}>
          {t('quote.unassignBody', { name: td(assignedBuilderName) })}
        </Text>
      </Dialog>
    </Panel>
  )
}

const styles = createStyles((c) => ({
  // Request cards.
  rqCard: { marginBottom: 8, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 11, paddingVertical: 10 },
  rqCardOpen: { borderColor: COLORS.brand[600] },
  rqTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rqAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.muted },
  rqQuote: { alignItems: 'flex-end' },
  rqQuoteLabel: { fontSize: 10.5, fontFamily: 'Inter_500Medium', color: c.textFaint },
  rqQuoteAmount: { marginTop: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text },
  rqBottom: { marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rqStatus: { flexShrink: 1 },
  rqActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // Find Builders cards.
  fbHead: { marginTop: -4, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  fbPin: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: c.brandSoft, paddingHorizontal: 9, paddingVertical: 4 },
  fbPinText: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: c.brandText },
  fbCount: { flexShrink: 1, fontSize: 11.5, fontFamily: 'Inter_500Medium', color: c.textMuted },
  fbNotice: { marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, backgroundColor: c.brandSoft, paddingHorizontal: 10, paddingVertical: 8 },
  fbNoticeText: { flex: 1, fontSize: 12, lineHeight: 16, fontFamily: 'Inter_600SemiBold', color: c.brandTextStrong },
  fbCard: { marginBottom: 8, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 11, paddingVertical: 10 },
  fbCardAssigned: { borderWidth: 1.5, borderColor: COLORS.brand[600], backgroundColor: c.brandSoft },
  fbCardOff: { opacity: 0.55 },
  fbCardPressed: { opacity: 0.85 },
  fbAssignedTag: { alignSelf: 'flex-start', marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: COLORS.brand[700], paddingHorizontal: 8, paddingVertical: 2 },
  fbAssignedTagText: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: '#ffffff' },
  fbTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fbAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.muted },
  fbWho: { flex: 1, minWidth: 0 },
  fbNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  fbName: { flexShrink: 1, fontSize: 14.5, fontFamily: 'Inter_700Bold', color: c.text },
  fbCompany: { marginTop: 1, fontSize: 11.5, fontFamily: 'Inter_500Medium', color: c.textMuted },
  fbNew: { flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 999, backgroundColor: '#d1fae5', paddingHorizontal: 6, paddingVertical: 1 },
  fbNewText: { fontSize: 9.5, fontFamily: 'Inter_600SemiBold', color: '#047857' },
  fbFacts: { marginTop: 4, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  fbFact: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fbFactText: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.textSecondary },
  fbServices: { marginTop: 8 },
  fbActions: { marginTop: 9, flexDirection: 'row', alignItems: 'center', gap: 8 },
  fbActionMain: { flex: 1 },
  view: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: 9999, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 1.75 },
  view2: { height: 5.25, width: 5.25, borderRadius: 9999, backgroundColor: '#dc2626' },
  text: { fontFamily: 'Inter_700Bold', textTransform: 'uppercase' },
  tone: { backgroundColor: '#1a5038' },
  tone2: { color: '#ffffff' },
  tone3: { borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  tone4: { color: c.text },
  tone5: { borderWidth: 1, borderColor: c.redBorder, backgroundColor: c.redSoft },
  tone6: { color: c.redTextSoft },
  pressable: { height: 31.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 7, paddingHorizontal: 10.5 },
  pressable2: { opacity: 0.5 },
  text2: { fontFamily: 'Inter_700Bold' },
  view3: { borderRadius: 7, backgroundColor: c.brandSoft, paddingHorizontal: 10.5, paddingVertical: 7 },
  text3: { fontFamily: 'Inter_700Bold', textTransform: 'uppercase', color: c.textFaint },
  text4: { marginTop: 1.75, fontFamily: 'Inter_700Bold', color: c.text },
  text5: { fontFamily: 'Inter_400Regular', color: c.textFaint },
  text6: { fontFamily: 'Inter_700Bold', color: c.text },
  assignedBox: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.subtle, padding: 10.5 },
  view4: { marginTop: 10.5 },
  view5: { borderRadius: 10.5, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 10.5 },
  view6: { flexDirection: 'row', alignItems: 'flex-start' },
  view7: { flex: 1 },
  text7: { fontFamily: 'Manrope_800ExtraBold', color: c.text },
  text8: { fontFamily: 'Inter_600SemiBold', color: c.textMuted },
  text9: { marginTop: 3.5, fontFamily: 'Inter_400Regular', color: c.textMuted },
  view8: { marginTop: 10.5, flexDirection: 'row', flexWrap: 'wrap' },
  view9: { marginTop: 7, flexDirection: 'row', flexWrap: 'wrap' },
  view10: { marginTop: 7 },
  view11: { flexDirection: 'row' },
  view12: { borderRadius: 9999, backgroundColor: c.brandSoft, paddingHorizontal: 10.5, paddingVertical: 3.5 },
  text10: { fontFamily: 'Inter_700Bold', color: c.brandTextStrong },
  text11: { marginTop: -3.5, marginBottom: 10.5, fontFamily: 'Inter_400Regular', color: c.textMuted },
  view13: { borderBottomWidth: 1, borderColor: c.borderSoft, paddingVertical: 10.5 },
  view14: { marginTop: 5.25, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  view15: { marginTop: 8.75, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' },
  tone7: { backgroundColor: c.skySoft },
  tone8: { color: c.skyText },
  tone9: { backgroundColor: c.emeraldSoft },
  tone10: { color: c.emeraldText },
  tone11: { backgroundColor: c.orangeSoft },
  tone12: { color: c.orangeText },
  tone13: { backgroundColor: c.violetSoft },
  tone14: { color: c.violetText },
  view16: { flexDirection: 'row', flexWrap: 'wrap' },
  view17: { borderRadius: 5.25, paddingHorizontal: 5.25, paddingVertical: 1.75 },
  text12: { fontFamily: 'Inter_600SemiBold' },
  view18: { borderRadius: 5.25, backgroundColor: c.muted, paddingHorizontal: 5.25, paddingVertical: 1.75 },
  text13: { fontFamily: 'Inter_600SemiBold', color: c.textSecondary },
  view19: { height: 31.5, alignItems: 'center', justifyContent: 'center', borderRadius: 7, borderWidth: 1, paddingHorizontal: 7 },
  view20: { height: 31.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 7, borderWidth: 1, borderColor: c.amberBorderSoft, backgroundColor: c.amberSoft, paddingHorizontal: 7 },
  view21: { height: 5.25, width: 5.25, borderRadius: 9999, backgroundColor: '#fbbf24' },
  text15: { fontFamily: 'Inter_700Bold', color: c.amberText },
  view30: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  view32: { height: 5.25, width: 5.25, borderRadius: 9999, backgroundColor: '#10b981' },
  text21: { fontFamily: 'Inter_700Bold', color: c.emeraldText },
  text23: { fontFamily: 'Inter_400Regular', color: c.textMuted },
  view35: { marginTop: 8.75, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  view36: { flexDirection: 'row', alignItems: 'center', borderRadius: 9999, borderWidth: 1, borderColor: c.emeraldBorderSoft, backgroundColor: c.emeraldSoft, paddingHorizontal: 10.5, paddingVertical: 5.25 },
  text26: { marginTop: 10.5, fontFamily: 'Inter_600SemiBold', color: c.textMuted },
  text27: { marginTop: 10.5, fontFamily: 'Inter_400Regular', color: c.textMuted },
}))
