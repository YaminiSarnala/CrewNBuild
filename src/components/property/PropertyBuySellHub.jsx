// Property Buy & Sell -- port of web components/property/PropertyBuySellHub.jsx
// (+ SellListingCard, PropertyDetailPanel). ONE component for the House Owner
// and the Builder: the same published feed, the same listings table, the same
// endpoints (api/properties). The caller only picks which tab opens first.
//
//   Buy   BuyBrowse: the web's search (city, localities, every filter, sort,
//         pages) in the phone's own layout; cards with a photo carousel.
//   Sell  the signed-in seller's own listings. Two cards, Sell Property and Rent
//         Property, open the form for sale or for monthly rent.
//   Rent  the same search as Buy over listings for rent (BuyBrowse RENT), with
//         its own place, filters and monthly-rent ranges.
// Tapping a card (or View Details) opens the listing full screen
// (PropertyDetailScreen): there a buyer sends an enquiry with an optional offer,
// and the seller edits it, moves its status or deletes it. The lists reload
// when this screen comes back into view.
//
// Seller contact is shown only when the server says so (can_view_contact).
// Every photo is loaded with the sign-in header (imageSource): /files/ answers
// "Authentication required" otherwise.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { useSelector } from 'react-redux'
import {
  Bath, BedDouble, Camera, ChevronRight, Compass, Eye, KeyRound, Phone, Layers, MapPin, Maximize2, Search, SlidersHorizontal, Sofa, Store,
} from 'lucide-react-native'
import { fetchMyPropertyListings } from '../../api/properties'
import { ActionButton, SegmentTabs } from '../builder/BuilderUi'
import {
  PhotoCarousel, STATUS_LABEL_KEYS, STATUS_TONES, areaLabel, bhkLabel, codeLabel, facingLabel, galleryOf, readableCode,
} from './propertyListingParts'
import { useLanguage } from '../../i18n/LanguageContext'
import { formatNumber } from '../../utils/formatters'
import BuyBrowse from './BuyBrowse'
import { LISTING_RENT, LISTING_SALE, priceText } from './rentalTerms'
import OwnerContactSheet from './OwnerContactSheet'
import { ListingCardsSkeleton } from './PropertySkeletons'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const listOf = (data) => (Array.isArray(data) ? data : data?.listings || data?.items || [])

// ---------------------------------------------------------------- card (web SellListingCard)

function ListingCard({ listing, browse, onOpen, onContact }) {
  const { t, td } = useLanguage()
  const gallery = galleryOf(listing)
  const photoCount = gallery.length
  const place = [[listing.city, listing.state].filter(Boolean).map((part) => td(part)).join(', '), listing.pincode].filter(Boolean).join(' - ')
  const facts = [
    areaLabel(listing, t) ? { key: 'area', Icon: Maximize2, text: areaLabel(listing, t) } : null,
    bhkLabel(listing, t) ? { key: 'bhk', Icon: BedDouble, text: bhkLabel(listing, t) } : null,
    Number(listing.bathrooms) > 0 ? { key: 'bath', Icon: Bath, text: `${listing.bathrooms} ${t('property.bathrooms')}` } : null,
    listing.facing ? { key: 'facing', Icon: Compass, text: facingLabel(t, listing.facing, td) } : null,
    listing.furnishing ? { key: 'furnishing', Icon: Sofa, text: codeLabel(t, 'property.furnishing', listing.furnishing, td) } : null,
    Number(listing.floors) > 0 ? { key: 'floors', Icon: Layers, text: `${listing.floors} ${t('property.floors')}` } : null,
  ].filter(Boolean).slice(0, 3)
  const showStatus = !browse && listing.status && listing.status !== 'LISTED'

  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [styles.card, pressed ? styles.cardPressed : null]}>
      <PhotoCarousel images={gallery} height={190} onPressPhoto={onOpen} showCounter={false} lazy>
        <View pointerEvents="none" style={styles.cardTagsLeft}>
          <Text style={[styles.tag, { backgroundColor: '#059669', color: '#ffffff' }]}>
            {codeLabel(t, 'property.listing', listing.listing_type, td) || t('property.listing.SALE')}
          </Text>
          {showStatus ? (
            <Text style={[styles.tag, { backgroundColor: STATUS_TONES[listing.status] || '#334155', color: '#ffffff' }]}>
              {STATUS_LABEL_KEYS[listing.status] ? t(STATUS_LABEL_KEYS[listing.status]) : td(readableCode(listing.status))}
            </Text>
          ) : null}
        </View>
        <Text pointerEvents="none" style={[styles.tag, styles.cardTypeTag]}>{codeLabel(t, 'property.type', listing.property_type, td) || t('property.property')}</Text>
        {photoCount > 0 ? (
          <View pointerEvents="none" style={styles.cardPhotoCount}>
            <Camera size={12} color="#ffffff" />
            <Text style={styles.cardPhotoCountText}>{t('property.photosCount', { count: photoCount })}</Text>
          </View>
        ) : null}
      </PhotoCarousel>
      <View style={styles.cardBody}>
        {/* The Property ID; on the seller's own card, how many people opened it. */}
        {listing.property_reference || !browse ? (
          <View style={styles.idLine}>
            {listing.property_reference ? <Text style={styles.idText} numberOfLines={1}>{listing.property_reference}</Text> : <View />}
            {!browse ? (
              <View style={styles.views} accessibilityLabel={t(Number(listing.view_count) === 1 ? 'property.viewsOne' : 'property.views', { count: formatNumber(Number(listing.view_count) || 0) })}>
                <Eye size={13} color={COLORS.slate[500]} />
                <Text style={styles.viewsText}>{t(Number(listing.view_count) === 1 ? 'property.viewsOne' : 'property.views', { count: formatNumber(Number(listing.view_count) || 0) })}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <View style={styles.rowBetween}>
          <Text style={styles.price}>{priceText(t, listing)}</Text>
          {listing.is_negotiable ? <Text style={styles.negotiable}>{t('property.negotiable')}</Text> : null}
        </View>
        <Text style={styles.cardTitle} numberOfLines={1}>{td(listing.title)}</Text>
        {place ? (
          <View style={styles.placeRow}>
            <MapPin size={13} color={COLORS.slate[500]} />
            <Text style={styles.placeText} numberOfLines={1}>{place}</Text>
          </View>
        ) : null}
        {facts.length ? (
          <View style={styles.facts}>
            {facts.map(({ key, Icon, text }) => (
              <View key={key} style={styles.fact}>
                <Icon size={13} color={COLORS.slate[500]} />
                <Text style={styles.factText} numberOfLines={1}>{text}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.cardButtons}>
          <ActionButton small tone="outline" icon={Eye} label={t('property.viewDetails')} onPress={onOpen} style={{ flex: 1 }} />
          {browse && onContact ? <ActionButton small icon={Phone} label={t('property.contact.title')} onPress={() => onContact(listing)} style={{ flex: 1 }} /> : null}
          {!browse ? <ActionButton small icon={SlidersHorizontal} label={t('property.viewManage')} onPress={onOpen} style={{ flex: 1 }} /> : null}
        </View>
      </View>
    </Pressable>
  )
}

// ---------------------------------------------------------------- Sell: the two ways to list

/** Sell Property (for sale: buyers find it on Buy) and Rent Property (tenants find it on Rent). */
function SellChoices({ onChoose }) {
  const { t } = useLanguage()
  const choices = [
    { type: LISTING_SALE, Icon: Store, title: 'property.sell.saleTitle', text: 'property.sell.saleText', action: 'property.sell.saleAction' },
    { type: LISTING_RENT, Icon: KeyRound, title: 'property.sell.rentTitle', text: 'property.sell.rentText', action: 'property.sell.rentAction' },
  ]
  return (
    <View style={styles.choices} accessibilityLabel={t('property.sell.choices')}>
      {choices.map(({ type, Icon, title, text, action }) => (
        <Pressable
          key={type}
          onPress={() => onChoose(type)}
          accessibilityRole="button"
          accessibilityLabel={t(action)}
          style={({ pressed }) => [styles.choice, pressed ? { opacity: 0.85 } : null]}
        >
          <View style={styles.choiceIcon}><Icon size={18} color={COLORS.brand[700]} /></View>
          <Text style={styles.choiceTitle} numberOfLines={1}>{t(title)}</Text>
          <Text style={styles.choiceText} numberOfLines={3}>{t(text)}</Text>
          <View style={styles.choiceAction}>
            <Text style={styles.choiceActionText} numberOfLines={1}>{t(action)}</Text>
            <ChevronRight size={14} color="#ffffff" />
          </View>
        </Pressable>
      ))}
    </View>
  )
}

// ---------------------------------------------------------------- the hub

/**
 * `tab` + `onTabChange` let a screen that draws its own tab bar (the Builder's
 * Buy & Sell, which adds Materials) drive the hub; `hideTabs` then hides the
 * hub's own Buy / Sell switch. Otherwise the hub keeps its tab itself.
 */
export default function PropertyBuySellHub({
  initialTab = 'buy', tab: controlledTab, onTabChange, hideTabs = false, projects = [], defaultCountry = 'India',
}) {
  const { t, td } = useLanguage()
  const navigation = useNavigation()
  const [ownTab, setOwnTab] = useState(initialTab)
  const currentUserId = useSelector((state) => state.auth.user?.id)
  // Contact Owner on a Buy card: the seller's name and phone in a small sheet.
  const [contactListing, setContactListing] = useState(null)
  const tab = controlledTab || ownTab
  const setTab = (next) => { setOwnTab(next); onTabChange?.(next) }
  // Buy and Rent each keep their own search: once opened, a search tab stays
  // mounted (hidden) so coming back finds it as it was left.
  const [opened, setOpened] = useState(() => ({ [initialTab]: true }))
  useEffect(() => { setOpened((current) => (current[tab] ? current : { ...current, [tab]: true })) }, [tab])

  // --- Sell
  const [myListings, setMyListings] = useState([])
  const [loadingMine, setLoadingMine] = useState(true)

  const loadMine = useCallback(async () => {
    setLoadingMine(true)
    try {
      setMyListings(listOf(await fetchMyPropertyListings()))
    } catch {
      setMyListings([])
    } finally {
      setLoadingMine(false)
    }
  }, [])

  // Load the open tab, and again whenever this screen comes back into view (a
  // listing may have been edited, moved on or deleted on its own screen).
  // (Buy loads and reloads itself: BuyBrowse.)
  useFocusEffect(useCallback(() => {
    if (tab === 'sell') loadMine()
  }, [tab, loadMine]))

  // The listing opens full screen (PropertyDetailScreen).
  // One tap opens a property: View Details, the photo, the card or the map preview
  // are ignored after that until this screen is back in view (no double pages).
  const opening = useRef(false)
  useFocusEffect(useCallback(() => { opening.current = false }, []))
  const openDetail = (listing) => {
    if (opening.current) return
    opening.current = true
    navigation.navigate('PropertyDetail', { listingId: listing.id, listing, projects, defaultCountry })
    // If the page did not open (this screen is still in view), taps work again.
    setTimeout(() => { if (navigation.isFocused()) opening.current = false }, 1500)
  }

  // Sell Property / Rent Property open the form full screen (PropertyFormScreen).
  const addProperty = (listingType = LISTING_SALE) => navigation.navigate('PropertyForm', { projects, defaultCountry, listingType })
  const searchCard = (listing) => (
    <ListingCard
      listing={listing}
      browse
      onOpen={() => openDetail(listing)}
      onContact={String(listing.seller_id) === String(currentUserId) ? null : setContactListing}
    />
  )

  const typeLabel = (type) => codeLabel(t, 'property.type', type, td) || t('property.property')

  return (
    <View>
      {!hideTabs ? (
        <View style={styles.tabRow}>
          <View style={{ flex: 1 }}>
            <SegmentTabs
              tabs={[
                { id: 'buy', label: t('property.tab.buy'), icon: Search },
                { id: 'sell', label: t('property.tab.sell'), icon: Store },
                { id: 'rent', label: t('property.tab.rent'), icon: KeyRound },
              ]}
              active={tab}
              onChange={setTab}
            />
          </View>
        </View>
      ) : null}

      {['buy', 'rent'].map((id) => (opened[id] ? (
        <View key={id} style={tab === id ? null : styles.hidden}>
          <BuyBrowse
            listingType={id === 'rent' ? LISTING_RENT : LISTING_SALE}
            active={tab === id}
            typeLabel={typeLabel}
            onOpenListing={openDetail}
            renderCard={searchCard}
          />
        </View>
      ) : null))}
      {tab === 'sell' ? (
        <View>
          <SellChoices onChoose={addProperty} />
          {loadingMine && !myListings.length ? (
            <ListingCardsSkeleton count={2} manage />
          ) : myListings.length ? (
            myListings.map((listing) => <ListingCard key={listing.id} listing={listing} onOpen={() => openDetail(listing)} />)
          ) : (
            <Empty Icon={Store} title={t('property.empty.mineTitle')} message={t('property.empty.mineMessage')} />
          )}
        </View>
      ) : null}

      <OwnerContactSheet listing={contactListing} onClose={() => setContactListing(null)} />
    </View>
  )
}

function Empty({ Icon, title, message }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Icon size={20} color={COLORS.brand[700]} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{message}</Text>
    </View>
  )
}

const styles = createStyles((c) => ({
  tabRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  hidden: { display: 'none' },

  choices: { marginBottom: 14, flexDirection: 'row', gap: 10 },
  choice: { flex: 1, minWidth: 0, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 12 },
  choiceIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  choiceTitle: { marginTop: 8, fontSize: 14.5, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  choiceText: { marginTop: 3, minHeight: 48, fontSize: 11.5, lineHeight: 16, fontFamily: 'Inter_400Regular', color: c.textMuted },
  choiceAction: { marginTop: 10, height: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 10, backgroundColor: '#1a5038', paddingHorizontal: 8 },
  choiceActionText: { flexShrink: 1, fontSize: 12.5, fontFamily: 'Inter_700Bold', color: '#ffffff' },

  cardPressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  card: { marginBottom: 14, overflow: 'hidden', borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  cardTagsLeft: { position: 'absolute', left: 12, top: 12, gap: 6, alignItems: 'flex-start' },
  tag: { overflow: 'hidden', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, fontSize: 11, fontWeight: '700' },
  cardTypeTag: { position: 'absolute', right: 12, top: 12, backgroundColor: '#ffffff', color: '#0f172a' },
  cardPhotoCount: { position: 'absolute', right: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 8, paddingVertical: 4 },
  cardPhotoCountText: { color: '#ffffff', fontSize: 11, fontWeight: '600' },
  cardBody: { padding: 14 },
  idLine: { marginBottom: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  idText: { flexShrink: 1, overflow: 'hidden', borderRadius: 6, backgroundColor: c.muted, paddingHorizontal: 7, paddingVertical: 2, fontSize: 11, letterSpacing: 0.4, fontFamily: 'Inter_700Bold', color: c.textSecondary },
  views: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: c.brandSoft, paddingHorizontal: 8, paddingVertical: 3 },
  viewsText: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.brandTextStrong },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  price: { flexShrink: 1, fontSize: 21, fontWeight: '800', color: c.brandTextStrong },
  negotiable: { overflow: 'hidden', borderRadius: 999, backgroundColor: '#fff7ed', color: '#ea580c', paddingHorizontal: 10, paddingVertical: 3, fontSize: 11, fontWeight: '700' },
  cardTitle: { marginTop: 4, fontSize: 15, fontWeight: '800', color: c.text },
  placeRow: { marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 5 },
  placeText: { flexShrink: 1, fontSize: 12.5, color: c.textMuted, fontWeight: '600' },
  facts: { marginTop: 10, flexDirection: 'row', gap: 6 },
  fact: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 8, backgroundColor: c.borderSoft, paddingHorizontal: 6, paddingVertical: 8 },
  factText: { flexShrink: 1, fontSize: 11, fontWeight: '600', color: c.textSoft },
  cardButtons: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: c.borderSoft, flexDirection: 'row', gap: 8 },



  empty: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  emptyIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  emptyTitle: { marginTop: 10, fontSize: 15, fontWeight: '800', color: c.text },
  emptyText: { marginTop: 4, textAlign: 'center', fontSize: 12.5, color: c.textMuted },
}))
