// Buy & Sell → Buy, the phone's own layout over the web's search
// (GET /property-listings/search): results straight away (all cities, newest
// first); a search bar that opens the city + localities page; quick chips
// (Filters, Sort, BHK, Budget, Type); the chosen filters as removable chips; the
// count; the cards; "Show more" for the next page. Reloads when it comes back
// into view (a listing may have changed on its own screen).
//
// The Rent tab is this same screen with listingType RENT: listings for rent,
// prices as monthly rents, and the Rent filters (useful only there). Each tab
// keeps its own search; `active` says whether this one is on screen (a hidden
// one does not load).
import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useSelector } from 'react-redux'
import { ArrowUpDown, ChevronDown, Info, List, Map as MapIcon, SearchX, SlidersHorizontal, WifiOff, X } from 'lucide-react-native'
import { fetchListingByReference, searchPropertyListings } from '../../api/properties'
import { useLanguage } from '../../i18n/LanguageContext'
import { cityOptions, ownCityOf } from '../../utils/propertyCities'
import {
  SORTS, bhkLabel, compactRupees, countFilters, emptyFilters, filterChips, searchParams, visibleFilters,
} from './buySearch'
import { FiltersModal, QuickFilterSheet, SortSheet } from './BuyFilters'
import InlinePlaceSearch from './InlinePlaceSearch'
import BuyMapView from './BuyMapView'
import { LineSkeleton, ListingCardsSkeleton } from './PropertySkeletons'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const listOf = (data) => (Array.isArray(data?.listings) ? data.listings : Array.isArray(data) ? data : [])

/** `renderCard(listing)` draws one result card (the hub's ListingCard). */
export default function BuyBrowse({ renderCard, typeLabel, onOpenListing, listingType = 'SALE', active = true }) {
  const { t, td } = useLanguage()
  const user = useSelector((state) => state.auth.user)
  const rental = listingType === 'RENT'
  const [search, setSearch] = useState({ city: '', localities: [], filters: emptyFilters(), sort: 'newest', area: null, listingType })
  const [result, setResult] = useState({ listings: [], total: 0, page: 1, pageSize: 24, cities: [], status: 'loading', key: '' })
  const [loadingMore, setLoadingMore] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)
  // A Property ID typed in the search page: looked up, then opened (or a note).
  const [lookup, setLookup] = useState({ busy: false, notice: '' })
  const findProperty = async (reference) => {
    setLookup({ busy: true, notice: '' })
    try {
      const listing = await fetchListingByReference(reference)
      setLookup({ busy: false, notice: '' })
      onOpenListing?.(listing)
    } catch {
      setLookup({ busy: false, notice: t('property.buy.idNotFound') })
    }
  }
  const [sheet, setSheet] = useState(null) // 'filters' | 'sort' | 'bhk' | 'budget' | 'type'
  const request = useRef(0)

  // Page 1 of the current search; only the newest search may fill the list.
  const load = useCallback(async () => {
    const id = ++request.current
    setResult((current) => ({ ...current, status: 'loading' }))
    try {
      const data = await searchPropertyListings(searchParams(search, 1))
      if (id !== request.current) return
      setResult({
        listings: listOf(data),
        total: Number(data?.total) || listOf(data).length,
        page: Number(data?.page) || 1,
        pageSize: Number(data?.page_size) || 24,
        cities: Array.isArray(data?.cities) ? data.cities : [],
        status: 'ready',
        key: JSON.stringify(search),
      })
    } catch {
      if (id === request.current) setResult((current) => ({ ...current, listings: [], total: 0, status: 'failed' }))
    }
  }, [search])
  useFocusEffect(useCallback(() => { if (active) load() }, [load, active]))

  const loadMore = async () => {
    if (loadingMore) return
    const id = request.current
    setLoadingMore(true)
    try {
      const data = await searchPropertyListings(searchParams(search, result.page + 1))
      if (id !== request.current) return
      setResult((current) => {
        const seen = new Set(current.listings.map((listing) => listing.id))
        return { ...current, listings: [...current.listings, ...listOf(data).filter((listing) => !seen.has(listing.id))], page: Number(data?.page) || current.page + 1 }
      })
    } catch {
      // The button stays; tapping it again retries.
    } finally {
      setLoadingMore(false)
    }
  }

  // The Filters page's live count for a draft.
  const countFor = async (filters) => Number((await searchPropertyListings(searchParams({ ...search, filters }, 1)))?.total) || 0

  const update = (patch) => setSearch((current) => ({ ...current, ...patch }))
  const setFilters = (filters) => update({ filters })
  const { filters } = search
  const show = visibleFilters(filters.propertyType, rental)
  const chips = filterChips(filters, t, typeLabel, rental)
  const filterCount = countFilters(filters)
  const cities = cityOptions(search.city ? [...result.cities, search.city] : result.cities, ownCityOf(user, result.cities))
  const sortLabel = t(SORTS.find((sort) => sort.id === search.sort)?.labelKey || 'property.buy.sortBy')
  const left = Math.max(0, result.total - result.listings.length)
  // A new search shows skeletons; reloading the same one keeps the cards up.
  const skeleton = result.status === 'loading' && (!result.listings.length || result.key !== JSON.stringify(search))

  // (A map area is said by the banner below, with its own Clear.)
  const where = search.area ? '' : [search.city && td(search.city), ...search.localities.map((place) => td(place.name))].filter(Boolean).join(' · ')
  const bhkValue = filters.bhk.length ? `${filters.bhk.join(', ')} ${t('property.buy.bhk')}` : t('property.buy.bhk')
  const budgetValue = filters.minPrice != null || filters.maxPrice != null
    ? [filters.minPrice != null ? compactRupees(filters.minPrice) : '', filters.maxPrice != null ? compactRupees(filters.maxPrice) : ''].join(' – ').replace(/^ – /, '≤ ').replace(/ – $/, '+')
    : t(rental ? 'property.rent.rentRange' : 'property.buy.priceRange')

  return (
    <View>
      {/* City ▾ + type in place (suggestions, chips) */}
      <InlinePlaceSearch
        city={search.city}
        localities={search.localities}
        cities={cities}
        listingType={listingType}
        onChange={(where_) => update({ ...where_, area: null })}
        onPropertyId={findProperty}
      />

      {/* Quick chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick}>
        <QuickChip Icon={SlidersHorizontal} label={t('property.buy.filters')} badge={filterCount} on={filterCount > 0} onPress={() => setSheet('filters')} />
        <QuickChip Icon={ArrowUpDown} label={sortLabel} on={search.sort !== 'newest'} onPress={() => setSheet('sort')} />
        <QuickChip label={filters.propertyType ? typeLabel(filters.propertyType) : t('property.type')} on={Boolean(filters.propertyType)} caret onPress={() => setSheet('type')} />
        {show.bhk ? <QuickChip label={filters.bhk.length === 1 ? bhkLabel(t, filters.bhk[0]) : bhkValue} on={filters.bhk.length > 0} caret onPress={() => setSheet('bhk')} /> : null}
        <QuickChip label={budgetValue} on={filters.minPrice != null || filters.maxPrice != null} caret onPress={() => setSheet('budget')} />
      </ScrollView>

      {/* Chosen filters */}
      {chips.length ? (
        <View style={styles.chosen}>
          {chips.map((chip) => (
            <Pressable key={chip.key} onPress={() => setFilters(chip.remove(filters))} accessibilityLabel={t('property.buy.removeFilter', { name: chip.label })} style={styles.chosenChip}>
              <Text style={styles.chosenText} numberOfLines={1}>{chip.label}</Text>
              <X size={13} color={COLORS.brand[800]} />
            </Pressable>
          ))}
          <Pressable onPress={() => setFilters(emptyFilters())} hitSlop={6} style={styles.clearAll}>
            <Text style={styles.clearAllText}>{t('property.buy.clearAll')}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* A Property ID that was not found; a map area being searched. */}
      {lookup.busy ? <ListingCardsSkeleton count={1} /> : null}
      {lookup.notice ? (
        <View style={styles.notice}>
          <Info size={15} color="#b45309" />
          <Text style={styles.noticeText}>{lookup.notice}</Text>
          <Pressable onPress={() => setLookup({ busy: false, notice: '' })} hitSlop={10} accessibilityLabel={t('dash.common.close')}>
            <X size={15} color={COLORS.slate[500]} />
          </Pressable>
        </View>
      ) : null}
      {search.area ? (
        <View style={styles.areaBanner}>
          <MapIcon size={15} color={COLORS.brand[700]} />
          <Text style={styles.areaBannerText}>{t('property.map.areaActive')}</Text>
          <Pressable onPress={() => update({ area: null })} hitSlop={8}>
            <Text style={styles.areaClear}>{t('property.map.clearArea')}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Count, and List / Map */}
      <View style={styles.countRow}>
        {skeleton ? <LineSkeleton width={150} height={13} /> : (
          <Text style={styles.count}>
            {result.total === 1 ? t('property.buy.countOne') : t('property.buy.count', { count: result.total })}
          </Text>
        )}
        <View style={styles.viewToggle} accessibilityLabel={t('property.map.viewLabel')}>
          <Pressable onPress={() => setMapOpen(false)} accessibilityRole="button" accessibilityState={{ selected: !mapOpen }} style={[styles.viewItem, !mapOpen ? styles.viewItemOn : null]}>
            <List size={15} color={!mapOpen ? '#ffffff' : COLORS.slate[600]} />
          </Pressable>
          <Pressable onPress={() => setMapOpen(true)} accessibilityRole="button" accessibilityLabel={t('property.map.mapView')} accessibilityState={{ selected: mapOpen }} style={[styles.viewItem, mapOpen ? styles.viewItemOn : null]}>
            <MapIcon size={15} color={mapOpen ? '#ffffff' : COLORS.slate[600]} />
            <Text style={[styles.viewText, mapOpen ? styles.viewTextOn : null]}>{t('property.map.mapView')}</Text>
          </Pressable>
        </View>
      </View>

      {skeleton ? (
        <ListingCardsSkeleton count={3} />
      ) : result.status === 'failed' ? (
        <Message Icon={WifiOff} title={t('property.buy.failedTitle')} text={t('property.buy.failedMessage')} action={t('dash.engineer.liveCamera.retry')} onAction={load} />
      ) : !result.listings.length ? (
        <Message
          Icon={SearchX}
          title={t('property.buy.emptyTitle')}
          text={t('property.buy.emptyMessage')}
          action={filterCount || where ? t('property.buy.reset') : null}
          onAction={() => setSearch((current) => ({ ...current, city: '', localities: [], area: null, filters: emptyFilters() }))}
        />
      ) : (
        <>
          {result.listings.map((listing) => <View key={listing.id}>{renderCard(listing)}</View>)}
          {left > 0 ? (
            <Pressable onPress={loadMore} disabled={loadingMore} accessibilityRole="button" style={({ pressed }) => [styles.more, pressed ? styles.pressed : null]}>
              {loadingMore ? <ActivityIndicator color={COLORS.brand[700]} /> : <Text style={styles.moreText}>{t('se.hist.showMore', { count: left })}</Text>}
            </Pressable>
          ) : null}
        </>
      )}

      <BuyMapView
        visible={mapOpen && active}
        listings={result.listings}
        area={search.area}
        searching={result.status === 'loading'}
        onSearchArea={(area) => update({ area })}
        onOpenListing={(listing) => { setMapOpen(false); onOpenListing?.(listing) }}
        onClose={() => setMapOpen(false)}
      />
      <FiltersModal
        visible={sheet === 'filters'}
        filters={filters}
        typeLabel={typeLabel}
        rental={rental}
        countFor={countFor}
        onApply={(next) => { setFilters(next); setSheet(null) }}
        onClose={() => setSheet(null)}
      />
      <SortSheet visible={sheet === 'sort'} sort={search.sort} onChange={(sort) => update({ sort })} onClose={() => setSheet(null)} />
      <QuickFilterSheet
        kind={['bhk', 'budget', 'type'].includes(sheet) ? sheet : null}
        filters={filters}
        typeLabel={typeLabel}
        rental={rental}
        onApply={(next) => { setFilters(next); setSheet(null) }}
        onClose={() => setSheet(null)}
      />
    </View>
  )
}

function QuickChip({ Icon, label, on, badge, caret, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[styles.qChip, on ? styles.qChipOn : null]}>
      {Icon ? <Icon size={15} color={on ? '#ffffff' : COLORS.slate[600]} /> : null}
      <Text style={[styles.qText, on ? styles.qTextOn : null]} numberOfLines={1}>{label}</Text>
      {badge ? <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View> : null}
      {caret ? <ChevronDown size={14} color={on ? '#ffffff' : COLORS.slate[500]} /> : null}
    </Pressable>
  )
}

function Message({ Icon, title, text, action, onAction }) {
  return (
    <View style={styles.message}>
      <View style={styles.messageIcon}><Icon size={22} color={COLORS.brand[700]} /></View>
      <Text style={styles.messageTitle}>{title}</Text>
      <Text style={styles.messageText}>{text}</Text>
      {action ? (
        <Pressable onPress={onAction} style={styles.messageButton}><Text style={styles.messageButtonText}>{action}</Text></Pressable>
      ) : null}
    </View>
  )
}

const styles = createStyles((c) => ({
  pressed: { opacity: 0.8 },

  quick: { gap: 8, paddingVertical: 12 },
  qChip: { height: 38, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 14 },
  qChipOn: { borderColor: '#1a5038', backgroundColor: '#1a5038' },
  qText: { maxWidth: 170, fontSize: 13.5, fontFamily: 'Inter_600SemiBold', color: c.text },
  qTextOn: { color: '#ffffff' },
  badge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff', paddingHorizontal: 4 },
  badgeText: { fontSize: 11, fontFamily: 'Inter_700Bold', color: '#1a5038' },

  chosen: { marginBottom: 6, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chosenChip: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: c.brandSoft, paddingHorizontal: 12, paddingVertical: 6 },
  chosenText: { flexShrink: 1, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.brandTextStrong },
  clearAll: { paddingHorizontal: 4, paddingVertical: 6 },
  clearAllText: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: '#dc2626' },

  count: { flexShrink: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.textMuted },
  countRow: { marginTop: 4, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  viewToggle: { flexDirection: 'row', borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 3 },
  viewItem: { height: 30, minWidth: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9 },
  viewItemOn: { backgroundColor: '#1a5038' },
  viewText: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.textSecondary },
  viewTextOn: { color: '#ffffff' },
  notice: { marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, borderWidth: 1, borderColor: '#fde68a', backgroundColor: '#fffbeb', padding: 12 },
  noticeText: { flex: 1, fontSize: 12.5, lineHeight: 18, fontFamily: 'Inter_500Medium', color: '#92400e' },
  areaBanner: { marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, backgroundColor: c.brandSoft, padding: 12 },
  areaBannerText: { flex: 1, fontSize: 12.5, lineHeight: 18, fontFamily: 'Inter_500Medium', color: c.brandTextStrong },
  areaClear: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: '#dc2626' },
  more: { height: 48, marginTop: 2, marginBottom: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1.5, borderColor: '#1a5038', backgroundColor: c.card },
  moreText: { fontSize: 14.5, fontFamily: 'Inter_700Bold', color: '#1a5038' },

  message: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 20, borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  messageIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  messageTitle: { marginTop: 12, fontSize: 15.5, textAlign: 'center', fontFamily: 'Manrope_800ExtraBold', color: c.text },
  messageText: { marginTop: 6, fontSize: 13, lineHeight: 19, textAlign: 'center', fontFamily: 'Inter_400Regular', color: c.textMuted },
  messageButton: { marginTop: 14, borderRadius: 999, borderWidth: 1, borderColor: '#1a5038', paddingHorizontal: 18, paddingVertical: 9 },
  messageButtonText: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: '#1a5038' },
}))
