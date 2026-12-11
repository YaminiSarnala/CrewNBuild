// Property Buy & Sell -- port of web components/property/PropertyBuySellHub.jsx
// (+ SellListingCard, PropertyDetailPanel). ONE component for the House Owner
// and the Builder: the same published feed, the same listings table, the same
// endpoints (api/properties). The caller only picks which tab opens first.
//
//   Buy   search (as you type) + type / city / BHK filters and listing cards
//         with a swipeable photo carousel.
//   Sell  the signed-in seller's own listings. Add Property opens the form.
// Tapping a card (or View Details) opens the listing full screen
// (PropertyDetailScreen): there a buyer sends an enquiry with an optional offer,
// and the seller edits it, moves its status or deletes it. The lists reload
// when this screen comes back into view.
//
// Seller contact is shown only when the server says so (can_view_contact).
// Every photo is loaded with the sign-in header (imageSource): /files/ answers
// "Authentication required" otherwise.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import {
  Bath, BedDouble, Camera, Compass, Eye, Layers, MapPin, Maximize2, Plus, Search, SlidersHorizontal, Sofa, Store,
} from 'lucide-react-native'
import { fetchMyPropertyListings, fetchPropertyListings } from '../../api/properties'
import { ActionButton, SearchBox, SegmentTabs, SelectChip } from '../builder/BuilderUi'
import {
  PhotoCarousel, STATUS_LABEL_KEYS, STATUS_TONES, areaLabel, bhkLabel, codeLabel, facingLabel, galleryOf, readableCode,
} from './propertyListingParts'
import { useLanguage } from '../../i18n/LanguageContext'
import { formatMoney } from '../../utils/countryConfig'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const listOf = (data) => (Array.isArray(data) ? data : data?.listings || data?.items || [])

// ---------------------------------------------------------------- card (web SellListingCard)

function ListingCard({ listing, browse, onOpen }) {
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
    <Pressable onPress={onOpen} style={styles.card}>
      <PhotoCarousel images={gallery} height={190} onPressPhoto={onOpen} showCounter={false}>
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
        <View style={styles.rowBetween}>
          <Text style={styles.price}>{formatMoney(listing.price, listing.country)}</Text>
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
          {!browse ? <ActionButton small icon={SlidersHorizontal} label={t('property.viewManage')} onPress={onOpen} style={{ flex: 1 }} /> : null}
        </View>
      </View>
    </Pressable>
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
  const tab = controlledTab || ownTab
  const setTab = (next) => { setOwnTab(next); onTabChange?.(next) }

  // --- Buy
  const [feed, setFeed] = useState({ listings: [], property_types: [], cities: [] })
  const [loadingFeed, setLoadingFeed] = useState(true)
  const [searchInput, setSearchInput] = useState('')
  const [filters, setFilters] = useState({ search: '', propertyType: '', city: '', bedrooms: '' })

  // Search as you type: once typing pauses, not on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      const search = searchInput.trim()
      setFilters((current) => (current.search === search ? current : { ...current, search }))
    }, 400)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Only the newest search may fill the list.
  const feedRequest = useRef(0)
  const loadFeed = useCallback(async () => {
    const id = ++feedRequest.current
    setLoadingFeed(true)
    try {
      const data = await fetchPropertyListings(filters)
      if (id !== feedRequest.current) return
      setFeed({
        listings: listOf(data),
        property_types: Array.isArray(data?.property_types) ? data.property_types : [],
        cities: Array.isArray(data?.cities) ? data.cities : [],
      })
    } catch {
      if (id === feedRequest.current) setFeed({ listings: [], property_types: [], cities: [] })
    } finally {
      if (id === feedRequest.current) setLoadingFeed(false)
    }
  }, [filters])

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
  useFocusEffect(useCallback(() => {
    if (tab === 'buy') loadFeed()
    else loadMine()
  }, [tab, loadFeed, loadMine]))

  // The listing opens full screen (PropertyDetailScreen).
  const openDetail = (listing) => {
    navigation.navigate('PropertyDetail', { listingId: listing.id, listing, projects, defaultCountry })
  }

  // Add property opens the form full screen (PropertyFormScreen).
  const addProperty = () => navigation.navigate('PropertyForm', { projects, defaultCountry })

  const bhkOptions = [1, 2, 3, 4, 5].map((count) => ({ value: String(count), label: t('ui.owner.bhkPlus', { count }) }))

  return (
    <View>
      {!hideTabs ? (
        <View style={styles.tabRow}>
          <View style={{ flex: 1 }}>
            <SegmentTabs
              tabs={[{ id: 'buy', label: t('property.tab.buy'), icon: Search }, { id: 'sell', label: t('property.tab.sell'), icon: Store }]}
              active={tab}
              onChange={setTab}
            />
          </View>
        </View>
      ) : null}

      {tab === 'buy' ? (
        <View>
          <SearchBox value={searchInput} onChangeText={setSearchInput} placeholder={t('property.searchPh')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            <SelectChip
              placeholder={t('property.filter.allTypes')}
              value={filters.propertyType}
              options={feed.property_types.map((type) => ({ value: type, label: codeLabel(t, 'property.type', type, td) }))}
              onChange={(value) => setFilters((current) => ({ ...current, propertyType: value }))}
            />
            <SelectChip
              placeholder={t('property.filter.allCities')}
              value={filters.city}
              options={feed.cities.map((city) => ({ value: city, label: td(city) }))}
              onChange={(value) => setFilters((current) => ({ ...current, city: value }))}
            />
            <SelectChip
              placeholder={t('property.filter.anyBhk')}
              value={filters.bedrooms}
              options={bhkOptions}
              onChange={(value) => setFilters((current) => ({ ...current, bedrooms: value }))}
            />
          </ScrollView>
          {loadingFeed ? (
            <View style={styles.loading}><ActivityIndicator color={COLORS.brand[700]} /></View>
          ) : feed.listings.length ? (
            feed.listings.map((listing) => <ListingCard key={listing.id} listing={listing} browse onOpen={() => openDetail(listing)} />)
          ) : (
            <Empty Icon={Search} title={t('property.empty.noneTitle')} message={t('property.empty.noneMessage')} />
          )}
        </View>
      ) : (
        <View>
          <ActionButton
            icon={Plus}
            label={t('property.addProperty')}
            onPress={addProperty}
            style={{ marginBottom: 12 }}
          />
          {loadingMine ? (
            <View style={styles.loading}><ActivityIndicator color={COLORS.brand[700]} /></View>
          ) : myListings.length ? (
            myListings.map((listing) => <ListingCard key={listing.id} listing={listing} onOpen={() => openDetail(listing)} />)
          ) : (
            <Empty Icon={Store} title={t('property.empty.mineTitle')} message={t('property.empty.mineMessage')} />
          )}
        </View>
      )}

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
  filters: { gap: 8, paddingVertical: 10 },
  loading: { paddingVertical: 40, alignItems: 'center' },

  card: { marginBottom: 14, overflow: 'hidden', borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  cardTagsLeft: { position: 'absolute', left: 12, top: 12, gap: 6, alignItems: 'flex-start' },
  tag: { overflow: 'hidden', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, fontSize: 11, fontWeight: '700' },
  cardTypeTag: { position: 'absolute', right: 12, top: 12, backgroundColor: '#ffffff', color: '#0f172a' },
  cardPhotoCount: { position: 'absolute', right: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 8, paddingVertical: 4 },
  cardPhotoCountText: { color: '#ffffff', fontSize: 11, fontWeight: '600' },
  cardBody: { padding: 14 },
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
