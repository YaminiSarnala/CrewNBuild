// One property listing, full screen (opened from a Buy & Sell card).
//
// Photos across the top (back and share over them); a rounded sheet with the
// price (and price per sq ft), title, place, Property ID and key specs; then
// cards: Location (a small map), About, Property details, Amenities, Approvals,
// Video and the Seller. A bar fixed at the bottom:
//   - a buyer: Share and Call owner. The owner's phone is revealed with the
//     buyer's own account number (useOwnerPhone; the server decides, limits it,
//     records it and tells the seller). Buy & Sell has no enquiry or offer.
//   - the seller: Edit, the status moves (publish, under offer, sold …), Delete.
// Opening a listing that is not one's own counts one view for its seller.
//
// Route params: listingId, listing (the card's copy, shown while loading),
// projects + defaultCountry (for the edit form).
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Share, Text, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useSelector } from 'react-redux'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as Clipboard from 'expo-clipboard'
import { Image } from 'expo-image'
import { useVideoPlayer, VideoView } from 'expo-video'
import {
  ArrowLeft, BadgeCheck, Building2, Check, Copy, FileCheck, Info, KeyRound, MapPin, Pencil, Phone, Share2, Sparkles, Trash2,
} from 'lucide-react-native'
import { deletePropertyListing, fetchPropertyListing, recordPropertyView, updatePropertyListingStatus } from '../../api/properties'
import { imageSource } from '../../api/client'
import { ActionButton } from '../../components/builder/BuilderUi'
import { ImageViewer } from '../../components/StoredFile'
import { toast } from '../../components/Toast'
import {
  PhotoCarousel, SELLER_ROLE_KEYS, STATUS_LABEL_KEYS, STATUS_TONES, codeLabel, galleryOf, readableCode, statusActionsFor,
} from '../../components/property/propertyListingParts'
import { amenitiesOf, approvalsOf, detailFacts, keySpecs, pricePerSqft } from '../../components/property/listingDetails'
import ListingLocationMap, { listingPoint } from '../../components/property/ListingLocationMap'
import useOwnerPhone, { callUrl, displayPhone } from '../../components/property/useOwnerPhone'
import { PropertyDetailSkeleton } from '../../components/property/PropertySkeletons'
import { useLanguage } from '../../i18n/LanguageContext'
import { avatarFromPath } from '../../utils/avatars'
import { isRental, priceText, rentalFacts } from '../../components/property/rentalTerms'
import { apiErrorText } from '../../utils/builderHelpers'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const PHOTO_HEIGHT = 300
const GREEN = '#1a5038'

function ListingVideo({ url }) {
  const player = useVideoPlayer(imageSource(url), (instance) => { instance.loop = false })
  return <VideoView player={player} style={styles.video} contentFit="contain" nativeControls />
}

/** A titled white card. */
function Section({ Icon, title, children, note }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        {Icon ? <View style={styles.sectionIcon}><Icon size={15} color={COLORS.brand[700]} /></View> : null}
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {note ? <Text style={styles.sectionNote}>{note}</Text> : null}
      {children}
    </View>
  )
}

/** Label on the left, value on the right; rows divided by a hairline. */
function InfoRow({ Icon, label, value, last }) {
  return (
    <View style={[styles.infoRow, last ? null : styles.infoRowLine]}>
      <Icon size={16} color={COLORS.slate[500]} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  )
}

function About({ text }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [long, setLong] = useState(false)
  return (
    <>
      <Text
        style={styles.description}
        numberOfLines={open ? undefined : 5}
        onTextLayout={(event) => { if (!open && event.nativeEvent.lines.length > 5) setLong(true) }}
      >
        {text}
      </Text>
      {long ? (
        <Pressable onPress={() => setOpen((value) => !value)} hitSlop={8} style={{ marginTop: 8 }}>
          <Text style={styles.link}>{open ? t('catalog.showLess') : t('catalog.showMore')}</Text>
        </Pressable>
      ) : null}
    </>
  )
}

export default function PropertyDetailScreen({ navigation, route }) {
  const { t, td } = useLanguage()
  const insets = useSafeAreaInsets()
  const account = useSelector((state) => state.auth.user)
  const currentUserId = account?.id
  const { listingId, projects = [], defaultCountry = 'India' } = route.params || {}

  const [listing, setListing] = useState(route.params?.listing || null)
  const [loading, setLoading] = useState(true)
  const [viewerAt, setViewerAt] = useState(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    try {
      setListing(await fetchPropertyListing(listingId))
    } catch {
      // Keep the card's copy; the actions below still work with its id.
    } finally {
      setLoading(false)
    }
  }, [listingId])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const own = Boolean(listing) && currentUserId != null && String(listing.seller_id) === String(currentUserId)
  // A buyer's view, once the full listing is in (never the seller's own).
  useEffect(() => {
    if (!loading && listing?.property_reference && !own) recordPropertyView(listing.property_reference, currentUserId || '')
  }, [loading, listing?.property_reference, own, currentUserId])
  const owner = useOwnerPhone(listing, account, Boolean(listing) && !loading && !own)

  useEffect(() => {
    if (!copied) return undefined
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  if (!listing) return <PropertyDetailSkeleton />

  const gallery = galleryOf(listing)
  const address = [listing.address, listing.city, listing.state].filter(Boolean).join(', ')
  const typeLabel = codeLabel(t, 'property.type', listing.property_type, td) || t('property.property')
  const showStatus = own && listing.status && listing.status !== 'LISTED'
  const specs = keySpecs(listing, t, td)
  const facts = detailFacts(listing, t)
  const amenities = amenitiesOf(listing)
  const approvals = approvalsOf(listing, t)
  const point = listingPoint(listing)
  // A monthly rent has no price per sq ft.
  const perSqft = isRental(listing) ? '' : pricePerSqft(listing)
  const rentTerms = rentalFacts(t, listing)
  const sellerRole = SELLER_ROLE_KEYS[listing.seller_role] ? t(SELLER_ROLE_KEYS[listing.seller_role]) : td(readableCode(listing.seller_role))

  // --- the seller's actions
  const changeStatus = async (status) => {
    setBusy(true)
    try {
      await updatePropertyListingStatus(listing.id, status)
      toast.success(t('property.msg.statusUpdated'))
      await load()
    } catch (error) {
      toast.error(apiErrorText(error, t('property.msg.statusFailed')))
    } finally {
      setBusy(false)
    }
  }
  const remove = () => {
    Alert.alert(t('mobile.account.property.deleteTitle'), t('mobile.account.property.deleteBody', { title: td(listing.title) }), [
      { text: t('dash.common.cancel'), style: 'cancel' },
      {
        text: t('dash.common.delete'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true)
          try {
            await deletePropertyListing(listing.id)
            toast.success(t('property.msg.deleted'))
            navigation.goBack()
          } catch (error) {
            toast.error(apiErrorText(error, t('property.msg.deleteFailed')))
            setBusy(false)
          }
        },
      },
    ])
  }
  // Edit opens the form full screen with the full listing (gallery included).
  const edit = () => navigation.navigate('PropertyForm', { listing, projects, defaultCountry })

  const copyId = async () => {
    await Clipboard.setStringAsync(String(listing.property_reference))
    setCopied(true)
    toast.success(t('property.idCopied'))
  }
  const share = () => {
    if (!listing.share_url) return
    Share.share({ title: td(listing.title), message: `${td(listing.title)}\n${listing.share_url}` }).catch(() => {})
  }
  const call = () => { if (owner?.phone) Linking.openURL(callUrl(owner.phone)).catch(() => {}) }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <PhotoCarousel images={gallery} height={PHOTO_HEIGHT + insets.top} onPressPhoto={setViewerAt} bottomInset={24}>
          <View pointerEvents="box-none" style={[styles.photoTop, { top: insets.top + 8 }]}>
            <Pressable onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel={t('dash.common.back')} hitSlop={8} style={styles.round}>
              <ArrowLeft size={20} color="#0f172a" />
            </Pressable>
            {listing.share_url ? (
              <Pressable onPress={share} accessibilityRole="button" accessibilityLabel={t('property.share.share')} hitSlop={8} style={styles.round}>
                <Share2 size={18} color="#0f172a" />
              </Pressable>
            ) : null}
          </View>
          <View pointerEvents="none" style={styles.photoTags}>
            <Text style={[styles.tag, styles.tagGreen]}>{codeLabel(t, 'property.listing', listing.listing_type, td) || t('property.listing.SALE')}</Text>
            <Text style={[styles.tag, styles.tagWhite]}>{typeLabel}</Text>
          </View>
        </PhotoCarousel>

        <View style={styles.sheet}>
          {/* Price, title, place */}
          <View style={styles.priceRow}>
            <Text style={styles.price}>{priceText(t, listing)}</Text>
            {listing.is_negotiable ? <Text style={styles.negotiable}>{t('property.negotiable')}</Text> : null}
          </View>
          {perSqft ? <Text style={styles.perSqft}>{perSqft} / {t('property.sqft')}</Text> : null}
          <Text style={styles.title}>{td(listing.title)}</Text>
          {address || listing.pincode ? (
            <View style={styles.placeRow}>
              <MapPin size={15} color={COLORS.brand[600]} style={{ marginTop: 2 }} />
              <Text style={styles.place}>{td(address)}{listing.pincode ? `, ${listing.pincode}` : ''}</Text>
            </View>
          ) : null}

          <View style={styles.chipsRow}>
            {listing.property_reference ? (
              <Pressable onPress={copyId} accessibilityRole="button" accessibilityLabel={t('property.copyId')} style={styles.idChip}>
                <Text style={styles.idLabel}>{t('property.id')}</Text>
                <Text style={styles.idValue}>{listing.property_reference}</Text>
                {copied ? <Check size={14} color={COLORS.brand[700]} /> : <Copy size={14} color={COLORS.slate[500]} />}
              </Pressable>
            ) : null}
            {showStatus ? (
              <Text style={[styles.tag, { backgroundColor: STATUS_TONES[listing.status] || '#334155', color: '#ffffff' }]}>
                {STATUS_LABEL_KEYS[listing.status] ? t(STATUS_LABEL_KEYS[listing.status]) : td(readableCode(listing.status))}
              </Text>
            ) : null}
            {loading ? <ActivityIndicator size="small" color={COLORS.brand[700]} /> : null}
          </View>

          {/* Key specs */}
          <View style={styles.specs}>
            {specs.map(({ key, Icon, label, value }) => (
              <View key={key} style={styles.spec}>
                <View style={styles.specIcon}><Icon size={17} color={COLORS.brand[700]} /></View>
                <Text style={styles.specValue} numberOfLines={2}>{value}</Text>
                <Text style={styles.specLabel} numberOfLines={1}>{label}</Text>
              </View>
            ))}
          </View>

          <Section Icon={MapPin} title={t('property.location.title')}>
            {point ? <ListingLocationMap point={point} title={td(listing.title)} listing={listing} /> : <Text style={styles.muted}>{t('property.location.none')}</Text>}
          </Section>

          {listing.description ? (
            <Section Icon={Info} title={t('property.about')}>
              <About text={td(listing.description)} />
            </Section>
          ) : null}

          {rentTerms.length ? (
            <Section Icon={KeyRound} title={t('property.section.rental')}>
              {rentTerms.map((fact, index) => <InfoRow key={fact.key} Icon={fact.Icon} label={fact.label} value={fact.value} last={index === rentTerms.length - 1} />)}
            </Section>
          ) : null}

          {facts.length ? (
            <Section Icon={Building2} title={t('property.section.details')}>
              {facts.map((fact, index) => <InfoRow key={fact.key} Icon={fact.Icon} label={fact.label} value={fact.value} last={index === facts.length - 1} />)}
            </Section>
          ) : null}

          {amenities.length ? (
            <Section Icon={Sparkles} title={t('property.field.amenities')}>
              <View style={styles.amenities}>
                {amenities.map((code) => (
                  <View key={code} style={styles.amenity}>
                    <Check size={13} color={COLORS.brand[700]} strokeWidth={3} />
                    <Text style={styles.amenityText}>{t(`property.amenity.${code}`)}</Text>
                  </View>
                ))}
              </View>
            </Section>
          ) : null}

          {approvals.length ? (
            <Section Icon={BadgeCheck} title={t('property.section.approvals')} note={t('property.sellerProvided')}>
              {approvals.map((item, index) => <InfoRow key={item.key} Icon={FileCheck} label={item.label} value={item.value} last={index === approvals.length - 1} />)}
            </Section>
          ) : null}

          {listing.video_url ? (
            <Section title={t('property.detail.video')}>
              <ListingVideo url={listing.video_url} />
            </Section>
          ) : null}

          {listing.seller_name ? (
            <Section title={t('property.seller')}>
              <View style={styles.sellerRow}>
                <Image source={avatarFromPath(listing.seller_profile_image_url, listing.seller_role)} style={styles.avatar} contentFit="cover" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.sellerName} numberOfLines={1}>{td(listing.seller_name)}</Text>
                  <Text style={styles.muted} numberOfLines={1}>{sellerRole}</Text>
                </View>
              </View>
              {!own ? (
                owner?.phone ? (
                  <Pressable onPress={call} accessibilityRole="button" accessibilityLabel={t('property.contact.call', { name: td(listing.seller_name) })} style={styles.phoneRow}>
                    <View style={styles.phoneIcon}><Phone size={16} color="#ffffff" /></View>
                    <Text style={styles.phoneText}>{displayPhone(owner.phone)}</Text>
                  </Pressable>
                ) : (
                  <View style={[styles.phoneRow, styles.phoneRowMuted]}>
                    {owner?.loading ? <ActivityIndicator size="small" color={COLORS.brand[700]} /> : <Phone size={16} color={COLORS.slate[400]} />}
                    <Text style={styles.phoneWait}>{owner?.loading ? t('property.owner.loading') : t(owner?.errorKey || 'property.owner.error.failed')}</Text>
                  </View>
                )
              ) : null}
            </Section>
          ) : null}
        </View>
      </ScrollView>

      {/* Fixed at the bottom. */}
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        {own ? (
          <View style={styles.barWrap}>
            <ActionButton small icon={Pencil} label={t('property.editProperty')} disabled={busy} onPress={edit} />
            {statusActionsFor(listing).map((action) => (
              <ActionButton
                key={action.status}
                small
                tone={action.primary ? 'primary' : 'outline'}
                label={t(action.labelKey)}
                disabled={busy}
                onPress={() => changeStatus(action.status)}
              />
            ))}
            <ActionButton small tone="danger" icon={Trash2} label={t('dash.common.delete')} disabled={busy} onPress={remove} />
          </View>
        ) : (
          <View style={styles.buyerBar}>
            {/* Who you would call, then Share and a compact Call. */}
            <Image source={avatarFromPath(listing.seller_profile_image_url, listing.seller_role)} style={styles.barAvatar} contentFit="cover" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.barName} numberOfLines={1}>{td(owner?.name || listing.seller_name) || sellerRole}</Text>
              <Text style={styles.barRole} numberOfLines={1}>{owner?.phone ? displayPhone(owner.phone) : sellerRole}</Text>
            </View>
            {listing.share_url ? (
              <Pressable onPress={share} accessibilityRole="button" accessibilityLabel={t('property.share.share')} hitSlop={6} style={({ pressed }) => [styles.shareButton, pressed ? { opacity: 0.7 } : null]}>
                <Share2 size={18} color={GREEN} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={call}
              disabled={!owner?.phone}
              accessibilityRole="button"
              accessibilityLabel={owner?.phone ? t('property.contact.call', { name: td(owner.name || listing.seller_name) || sellerRole }) : t('property.contact.title')}
              style={({ pressed }) => [styles.callButton, !owner?.phone ? styles.callDisabled : null, pressed ? { opacity: 0.88 } : null]}
            >
              {owner?.loading ? <ActivityIndicator color="#ffffff" size="small" /> : <Phone size={15} color="#ffffff" />}
              <Text style={styles.callText}>{t('mobile.property.call')}</Text>
            </Pressable>
          </View>
        )}
      </View>

      {viewerAt != null ? <ImageViewer images={gallery} index={viewerAt} onClose={() => setViewerAt(null)} /> : null}
    </View>
  )
}

const styles = createStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.canvas },
  photoTop: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.94)' },
  photoTags: { position: 'absolute', left: 14, bottom: 34, flexDirection: 'row', gap: 6 },
  tag: { overflow: 'hidden', alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, fontSize: 11, fontFamily: 'Inter_700Bold' },
  tagGreen: { backgroundColor: '#059669', color: '#ffffff' },
  tagWhite: { backgroundColor: '#ffffff', color: '#0f172a' },

  sheet: { marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: c.canvas, paddingHorizontal: 16, paddingTop: 20 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  price: { flexShrink: 1, fontSize: 27, fontFamily: 'Manrope_800ExtraBold', color: c.brandTextStrong },
  negotiable: { overflow: 'hidden', borderRadius: 999, backgroundColor: '#fff7ed', color: '#ea580c', paddingHorizontal: 10, paddingVertical: 4, fontSize: 11, fontFamily: 'Inter_700Bold' },
  perSqft: { marginTop: 2, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.textMuted },
  title: { marginTop: 8, fontSize: 19, lineHeight: 25, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  placeRow: { marginTop: 6, flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  place: { flex: 1, fontSize: 13.5, lineHeight: 19, fontFamily: 'Inter_500Medium', color: c.textMuted },

  chipsRow: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  idChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 10, paddingVertical: 6 },
  idLabel: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: c.textFaint },
  idValue: { fontSize: 12.5, letterSpacing: 0.4, fontFamily: 'Inter_700Bold', color: c.text },

  specs: { marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  spec: { width: '31.6%', minHeight: 96, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 10 },
  specIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  specValue: { marginTop: 8, fontSize: 13.5, lineHeight: 17, fontFamily: 'Inter_700Bold', color: c.text },
  specLabel: { marginTop: 2, fontSize: 11, fontFamily: 'Inter_500Medium', color: c.textFaint },

  section: { marginTop: 14, borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 16 },
  sectionHead: { marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  sectionTitle: { flex: 1, fontSize: 15.5, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  sectionNote: { marginTop: -6, marginBottom: 8, fontSize: 11.5, fontFamily: 'Inter_500Medium', color: c.textFaint },

  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 11 },
  infoRowLine: { borderBottomWidth: 1, borderColor: c.borderSoft },
  infoLabel: { flex: 1, fontSize: 13.5, fontFamily: 'Inter_500Medium', color: c.textMuted },
  infoValue: { flex: 1.2, textAlign: 'right', fontSize: 13.5, lineHeight: 19, fontFamily: 'Inter_700Bold', color: c.text },

  description: { fontSize: 14, lineHeight: 21, fontFamily: 'Inter_400Regular', color: c.textMuted },
  link: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: COLORS.brand[700] },
  muted: { fontSize: 13, lineHeight: 18, fontFamily: 'Inter_500Medium', color: c.textMuted },

  amenities: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amenity: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: c.brandSoft, paddingHorizontal: 12, paddingVertical: 7 },
  amenityText: { fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.brandTextStrong },

  video: { height: 210, width: '100%', borderRadius: 14, backgroundColor: '#000000' },

  sellerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: c.muted },
  sellerName: { fontSize: 15.5, fontFamily: 'Inter_700Bold', color: c.text },
  phoneRow: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, backgroundColor: c.brandSoft, padding: 10 },
  phoneRowMuted: { backgroundColor: c.canvas },
  phoneIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: GREEN },
  phoneText: { fontSize: 16, letterSpacing: 0.3, fontFamily: 'Manrope_800ExtraBold', color: c.brandTextStrong },
  phoneWait: { flex: 1, fontSize: 12.5, lineHeight: 17, fontFamily: 'Inter_500Medium', color: c.textMuted },

  bar: { borderTopWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 16, paddingTop: 8 },
  barWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  buyerBar: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  barAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.muted },
  barName: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text },
  barRole: { marginTop: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.textMuted },
  shareButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  callButton: { height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 20, backgroundColor: GREEN, paddingHorizontal: 18 },
  callDisabled: { opacity: 0.5 },
  callText: { fontSize: 14, fontFamily: 'Inter_700Bold', color: '#ffffff' },
}))
