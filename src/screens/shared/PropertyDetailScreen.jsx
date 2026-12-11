// One property listing, full screen (opened from a Buy & Sell card). A photo
// carousel across the top, then price, place, facts, video, description and the
// seller; a bar fixed at the bottom with what this viewer can do:
//   - a buyer: an optional offer and Send request (a project request; needs a
//     complete profile, and resumes after the profile is saved);
//   - the seller: Edit, the status moves (publish, under offer, sold …) and Delete.
// The listing is always re-read: the server decides whether the seller's contact
// may be shown (can_view_contact).
//
// Route params: listingId, listing (the card's copy, shown while loading),
// projects + defaultCountry (for the edit form).
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useSelector } from 'react-redux'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Image } from 'expo-image'
import { useVideoPlayer, VideoView } from 'expo-video'
import {
  ArrowLeft, Bath, BedDouble, Building2, CalendarClock, Compass, Home, Layers, MapPin, Maximize2, Pencil, Send, Sofa, Trash2,
} from 'lucide-react-native'
import { deletePropertyListing, fetchPropertyListing, sendPropertyRequest, updatePropertyListingStatus } from '../../api/properties'
import { imageSource } from '../../api/client'
import { ActionButton, LabeledInput } from '../../components/builder/BuilderUi'
import { BudgetInWords } from '../../components/form'
import { ImageViewer } from '../../components/StoredFile'
import { toast } from '../../components/Toast'
import {
  PhotoCarousel, SELLER_ROLE_KEYS, STATUS_ACTIONS, STATUS_LABEL_KEYS, STATUS_TONES, codeLabel, facingLabel, galleryOf,
  listingBedrooms, readableCode,
} from '../../components/property/propertyListingParts'
import { PropertyDetailSkeleton } from '../../components/property/PropertySkeletons'
import { useLanguage } from '../../i18n/LanguageContext'
import { useProfileGate } from '../../hooks/useProfileGate'
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight'
import { avatarFromPath } from '../../utils/avatars'
import { formatMoney } from '../../utils/countryConfig'
import { formatNumber } from '../../utils/formatters'
import { apiErrorText } from '../../utils/builderHelpers'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const PHOTO_HEIGHT = 300

function Fact({ Icon, label, value }) {
  if (!value && value !== 0) return null
  return (
    <View style={styles.fact}>
      <View style={styles.factIcon}><Icon size={16} color={COLORS.brand[700]} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.factLabel} numberOfLines={1}>{label}</Text>
        <Text style={styles.factValue} numberOfLines={1}>{value}</Text>
      </View>
    </View>
  )
}

function ListingVideo({ url }) {
  const player = useVideoPlayer(imageSource(url), (instance) => { instance.loop = false })
  return <VideoView player={player} style={styles.video} contentFit="contain" nativeControls />
}

export default function PropertyDetailScreen({ navigation, route }) {
  const { t, td } = useLanguage()
  const insets = useSafeAreaInsets()
  const keyboardHeight = useKeyboardHeight()
  // How far the bottom bar must rise with the keyboard open. Android reports the
  // keyboard's height WITHOUT the navigation bar, but this screen is drawn
  // edge-to-edge (down behind that bar), so the bar's height is added; iOS
  // reports the full height.
  const keyboardLift = keyboardHeight ? keyboardHeight + (Platform.OS === 'android' ? insets.bottom : 0) : 0
  const { requireCompleteProfile } = useProfileGate()
  const currentUserId = useSelector((state) => state.auth.user?.id)
  const { listingId, projects = [], defaultCountry = 'India' } = route.params || {}

  const [listing, setListing] = useState(route.params?.listing || null)
  const [loading, setLoading] = useState(true)
  const [viewerAt, setViewerAt] = useState(null)
  const [offerAmount, setOfferAmount] = useState('')
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)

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

  if (!listing) {
    return <PropertyDetailSkeleton />
  }

  const own = currentUserId != null && String(listing.seller_id) === String(currentUserId)
  const gallery = galleryOf(listing)
  const area = (value) => (Number(value) > 0 ? `${formatNumber(value)} ${t('property.sqft')}` : '')
  const address = [listing.address, listing.city, listing.state].filter(Boolean).join(', ')
  const typeLabel = codeLabel(t, 'property.type', listing.property_type, td) || t('property.property')
  const showStatus = own && listing.status && listing.status !== 'LISTED'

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
  // Edit opens the form full screen; the listing here is the full one (gallery
  // included), so a save never replaces the photos with an empty list. This
  // screen re-reads the listing when it comes back into view.
  const edit = () => navigation.navigate('PropertyForm', { listing, projects, defaultCountry })

  // --- a buyer's enquiry: a project request; needs a complete profile, and
  // resumes with the same offer once the profile is saved.
  const sendRequest = async (offer) => {
    if (requireCompleteProfile(() => sendRequest(offer))) return
    setSending(true)
    try {
      await sendPropertyRequest(listing.id, offer)
      toast.success(t('property.request.sent'))
      await load()
    } catch (error) {
      toast.error(apiErrorText(error, t('property.request.failed')))
    } finally {
      setSending(false)
    }
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <PhotoCarousel images={gallery} height={PHOTO_HEIGHT + insets.top} onPressPhoto={setViewerAt}>
          <View pointerEvents="box-none" style={[styles.photoTop, { top: insets.top + 8 }]}>
            <Pressable onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel={t('dash.common.back')} hitSlop={8} style={styles.back}>
              <ArrowLeft size={20} color="#0f172a" />
            </Pressable>
            <View style={styles.photoTags}>
              <Text style={[styles.tag, styles.tagGreen]}>{codeLabel(t, 'property.listing', listing.listing_type, td) || t('property.listing.SALE')}</Text>
              <Text style={[styles.tag, styles.tagWhite]}>{typeLabel}</Text>
            </View>
          </View>
        </PhotoCarousel>

        <View style={styles.body}>
          <View style={styles.rowBetween}>
            <Text style={styles.price}>{formatMoney(listing.price, listing.country)}</Text>
            {listing.is_negotiable ? <Text style={styles.negotiable}>{t('property.negotiable')}</Text> : null}
          </View>
          <Text style={styles.title}>{td(listing.title)}</Text>
          {address || listing.pincode ? (
            <View style={styles.placeRow}>
              <MapPin size={15} color={COLORS.brand[600]} style={{ marginTop: 1 }} />
              <Text style={styles.place}>{td(address)}{listing.pincode ? `, ${listing.pincode}` : ''}</Text>
            </View>
          ) : null}
          {showStatus ? (
            <Text style={[styles.tag, styles.statusTag, { backgroundColor: STATUS_TONES[listing.status] || '#334155' }]}>
              {STATUS_LABEL_KEYS[listing.status] ? t(STATUS_LABEL_KEYS[listing.status]) : td(readableCode(listing.status))}
            </Text>
          ) : null}
          {loading ? <ActivityIndicator style={{ marginTop: 10, alignSelf: 'flex-start' }} color={COLORS.brand[700]} /> : null}

          <Text style={styles.heading}>{t('ui.overview')}</Text>
          <View style={styles.facts}>
            <Fact Icon={BedDouble} label={t('property.bedrooms')} value={listingBedrooms(listing) > 0 ? listingBedrooms(listing) : ''} />
            <Fact Icon={Bath} label={t('property.bathrooms')} value={Number(listing.bathrooms) > 0 ? listing.bathrooms : ''} />
            <Fact Icon={Maximize2} label={t('property.builtUpArea')} value={area(listing.built_up_area)} />
            <Fact Icon={Maximize2} label={t('property.carpetArea')} value={area(listing.carpet_area)} />
            <Fact Icon={Maximize2} label={t('property.landArea')} value={area(listing.land_area)} />
            <Fact Icon={Layers} label={t('property.floors')} value={Number(listing.floors) > 0 ? listing.floors : ''} />
            <Fact Icon={Sofa} label={t('property.furnishing')} value={codeLabel(t, 'property.furnishing', listing.furnishing, td)} />
            <Fact Icon={Compass} label={t('property.facing')} value={facingLabel(t, listing.facing, td)} />
            <Fact Icon={CalendarClock} label={t('property.age')} value={Number(listing.age_years) > 0 ? `${listing.age_years}` : ''} />
            <Fact Icon={Home} label={t('property.type')} value={typeLabel} />
          </View>

          {listing.video_url ? (
            <>
              <Text style={styles.heading}>{t('property.detail.video')}</Text>
              <ListingVideo url={listing.video_url} />
            </>
          ) : null}

          {listing.description ? (
            <>
              <Text style={styles.heading}>{t('property.about')}</Text>
              <Text style={styles.description}>{td(listing.description)}</Text>
            </>
          ) : null}

          {listing.seller_name ? (
            <>
              <Text style={styles.heading}>{t('property.seller')}</Text>
              <View style={styles.seller}>
                <View style={styles.sellerRow}>
                  <Image source={avatarFromPath(listing.seller_profile_image_url, listing.seller_role)} style={styles.avatar} contentFit="cover" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sellerName} numberOfLines={1}>{td(listing.seller_name)}</Text>
                    <View style={[styles.placeRow, { marginTop: 2 }]}>
                      <Building2 size={12} color={COLORS.slate[500]} />
                      <Text style={styles.muted} numberOfLines={1}>
                        {SELLER_ROLE_KEYS[listing.seller_role] ? t(SELLER_ROLE_KEYS[listing.seller_role]) : td(readableCode(listing.seller_role))}
                      </Text>
                    </View>
                  </View>
                </View>
                {/* Exactly as the server decided: absent until a request is accepted. */}
                {listing.can_view_contact ? (
                  <Text style={styles.contact}>{[listing.seller_phone, listing.seller_email].filter(Boolean).join(' · ')}</Text>
                ) : (
                  <Text style={[styles.muted, { marginTop: 10 }]}>{t('property.contactHidden')}</Text>
                )}
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>

      {/* Fixed at the bottom; lifted above the keyboard while the offer is typed. */}
      <View style={[styles.bar, { paddingBottom: keyboardLift ? 10 : Math.max(insets.bottom, 10), marginBottom: keyboardLift }]}>
        {own ? (
          <View style={styles.barWrap}>
            <ActionButton small icon={Pencil} label={t('property.editProperty')} disabled={busy} onPress={edit} />
            {(STATUS_ACTIONS[listing.status] || []).map((action) => (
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
          <View style={styles.offerRow}>
            <View style={{ flex: 1 }}>
              <LabeledInput
                value={offerAmount}
                onChangeText={(value) => setOfferAmount(value.replace(/[^\d]/g, ''))}
                placeholder={t('property.request.offerPh')}
                keyboardType="number-pad"
                style={{ marginBottom: 0 }}
              />
              {/* The offer is in the property's own currency. */}
              <BudgetInWords value={offerAmount} country={listing.country} style={{ marginTop: 2 }} />
            </View>
            <ActionButton icon={Send} label={t('property.request.send')} busy={sending} disabled={sending} onPress={() => sendRequest(offerAmount)} />
          </View>
        )}
      </View>

      {viewerAt != null ? <ImageViewer images={gallery} index={viewerAt} onClose={() => setViewerAt(null)} /> : null}

    </View>
  )
}

const styles = createStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.canvas },
  center: { alignItems: 'center', justifyContent: 'center' },
  photoTop: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  back: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)' },
  photoTags: { alignItems: 'flex-end', gap: 6 },
  tag: { overflow: 'hidden', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, fontSize: 11, fontFamily: 'Inter_700Bold' },
  tagGreen: { backgroundColor: '#059669', color: '#ffffff' },
  tagWhite: { backgroundColor: '#ffffff', color: '#0f172a' },
  statusTag: { marginTop: 10, alignSelf: 'flex-start', color: '#ffffff' },

  body: { padding: 16 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  price: { flexShrink: 1, fontSize: 26, fontFamily: 'Manrope_800ExtraBold', color: c.brandTextStrong },
  negotiable: { overflow: 'hidden', borderRadius: 999, backgroundColor: '#fff7ed', color: '#ea580c', paddingHorizontal: 10, paddingVertical: 3, fontSize: 11, fontFamily: 'Inter_700Bold' },
  title: { marginTop: 4, fontSize: 18, lineHeight: 24, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  placeRow: { marginTop: 6, flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  place: { flex: 1, fontSize: 13.5, lineHeight: 19, fontFamily: 'Inter_500Medium', color: c.textMuted },

  heading: { marginTop: 22, marginBottom: 10, fontSize: 15.5, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fact: { width: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 10 },
  factIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  factLabel: { fontSize: 11, fontFamily: 'Inter_500Medium', color: c.textFaint },
  factValue: { marginTop: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text },

  video: { height: 220, width: '100%', borderRadius: 14, backgroundColor: '#000000' },
  description: { fontSize: 14, lineHeight: 21, fontFamily: 'Inter_400Regular', color: c.textMuted },

  seller: { borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 14 },
  sellerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: c.borderSoft },
  sellerName: { fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text },
  contact: { marginTop: 10, fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text },
  muted: { flexShrink: 1, fontSize: 12.5, fontFamily: 'Inter_500Medium', color: c.textMuted },

  bar: { borderTopWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 16, paddingTop: 10 },
  barWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  offerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
}))
