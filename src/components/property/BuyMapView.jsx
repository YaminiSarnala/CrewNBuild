// Buy → Map View, full screen: the loaded results as price pins on a Google map.
//
// - The points are the approximate ones the search returns (~1 km); a listing
//   without a location is not placed (the count of those is said on top).
// - Listings at an identical point share one group pin ("3 · from ₹45 L") that
//   opens their list; a pin opens a preview card with View details.
// - Search this area: once the buyer pans or zooms, a button searches the area
//   in view (nothing is fetched until it is pressed).
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import MapView, { Marker } from 'react-native-maps'
import { Image } from 'expo-image'
import { ArrowLeft, Info, MapPin, Minus, Navigation, Plus, Search, X } from 'lucide-react-native'
import { imageSource } from '../../api/client'
import { MAP_PROVIDER, mapStyleMode } from './LocationPicker'
import { listingPoint, openInGoogleMaps } from './ListingLocationMap'
import { compactPriceText, priceText } from './rentalTerms'
import { codeLabel, coverOf } from './propertyListingParts'
import { useLanguage } from '../../i18n/LanguageContext'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const GREEN = '#1a5038'
const INDIA = { latitude: 22.5, longitude: 79.5, latitudeDelta: 24, longitudeDelta: 24 }

const located = (listing) => {
  const point = listing?.location
  return Boolean(point) && point.latitude != null && point.longitude != null
    && Number.isFinite(Number(point.latitude)) && Number.isFinite(Number(point.longitude))
}

/** Located listings grouped by identical point, in the results' order. */
function groupByPoint(listings) {
  const groups = new Map()
  for (const listing of listings) {
    const latitude = Number(listing.location.latitude)
    const longitude = Number(listing.location.longitude)
    const key = `${latitude},${longitude}`
    if (!groups.has(key)) groups.set(key, { key, coordinate: { latitude, longitude }, listings: [] })
    groups.get(key).listings.push(listing)
  }
  return [...groups.values()]
}

const regionToArea = (region) => ({
  north: region.latitude + region.latitudeDelta / 2,
  south: region.latitude - region.latitudeDelta / 2,
  east: region.longitude + region.longitudeDelta / 2,
  west: region.longitude - region.longitudeDelta / 2,
})
const areaToRegion = (area) => ({
  latitude: (area.north + area.south) / 2,
  longitude: (area.east + area.west) / 2,
  latitudeDelta: Math.max(0.005, area.north - area.south),
  longitudeDelta: Math.max(0.005, area.east - area.west),
})

/** A price bubble (or a group bubble) drawn as the marker. */
function PricePin({ label, selected, group }) {
  return (
    <View style={styles.pinWrap} collapsable={false}>
      <View style={[styles.pin, group ? styles.pinGroup : null, selected ? styles.pinSelected : null]}>
        <Text style={[styles.pinText, selected ? styles.pinTextSelected : null]} numberOfLines={1}>{label}</Text>
      </View>
      <View style={[styles.pinTail, selected ? styles.pinTailSelected : null]} />
    </View>
  )
}

function PreviewCard({ listing, onOpen, onClose }) {
  const { t, td } = useLanguage()
  const cover = coverOf(listing)
  const place = [listing.city, listing.state].filter(Boolean).map((part) => td(part)).join(', ')
  return (
    <Pressable onPress={() => onOpen(listing)} style={styles.preview} accessibilityLabel={t('property.map.preview', { title: td(listing.title) })}>
      {cover ? <Image source={imageSource(cover)} style={styles.previewImage} contentFit="cover" /> : (
        <View style={[styles.previewImage, styles.previewEmpty]}><MapPin size={20} color={COLORS.slate[400]} /></View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.previewPrice} numberOfLines={1}>{priceText(t, listing)}</Text>
        <Text style={styles.previewTitle} numberOfLines={1}>{td(listing.title)}</Text>
        <Text style={styles.previewPlace} numberOfLines={1}>{[codeLabel(t, 'property.type', listing.property_type, td), place].filter(Boolean).join(' · ')}</Text>
        <View style={styles.previewActions}>
          <Text style={styles.previewLink}>{t('property.viewDetails')} →</Text>
          <Pressable onPress={() => openInGoogleMaps(listingPoint(listing), { ...listing, title: td(listing.title) })} hitSlop={8} style={styles.mapsButton} accessibilityRole="link">
            <Navigation size={12} color={COLORS.brand[700]} />
            <Text style={styles.mapsText}>Google Maps</Text>
          </Pressable>
        </View>
      </View>
      <Pressable onPress={onClose} hitSlop={10} style={styles.previewClose} accessibilityLabel={t('dash.common.close')}>
        <X size={15} color={COLORS.slate[500]} />
      </Pressable>
    </Pressable>
  )
}

export default function BuyMapView({ visible, listings, area, searching, onSearchArea, onOpenListing, onClose }) {
  const { t, td } = useLanguage()
  const insets = useSafeAreaInsets()
  const map = useRef(null)
  const [selectedId, setSelectedId] = useState(null)
  const [groupKey, setGroupKey] = useState(null)
  const [moved, setMoved] = useState(null)
  // The map takes moves only once it is ready (it opens inside a sliding Modal).
  const [ready, setReady] = useState(false)
  const zoomedByButton = useRef(false)
  // Custom markers are re-drawn only briefly after a change (smooth panning).
  const [tracks, setTracks] = useState(true)

  const points = useMemo(() => listings.filter(located), [listings])
  const groups = useMemo(() => groupByPoint(points), [points])
  const missing = listings.length - points.length
  const selected = points.find((listing) => listing.id === selectedId) || null
  const openGroup = groups.find((group) => group.key === groupKey) || null
  const pointsKey = points.map((listing) => listing.id).join('|')

  // Android draws a custom marker as a picture: keep it live long enough for the
  // text to be drawn (a page of results is small, so it can stay live).
  useEffect(() => {
    setTracks(true)
    if (groups.length <= 40) return undefined
    const timer = setTimeout(() => setTracks(false), 2500)
    return () => clearTimeout(timer)
  }, [pointsKey, selectedId, groupKey, visible]) // eslint-disable-line react-hooks/exhaustive-deps

  // New results: close the preview; frame the pins unless the buyer is searching an area.
  useEffect(() => {
    setSelectedId(null)
    setGroupKey(null)
  }, [pointsKey])
  // Zoom in on the pins (web: one place at street level, several fitted in view),
  // once the map is ready, and again for each new set of results.
  useEffect(() => {
    if (!visible || !ready || area || !groups.length) return undefined
    const timer = setTimeout(() => {
      if (groups.length === 1) {
        map.current?.animateToRegion({ ...groups[0].coordinate, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 500)
      } else {
        map.current?.fitToCoordinates(groups.map((group) => group.coordinate), {
          edgePadding: { top: 110, right: 70, bottom: 110, left: 70 },
          animated: true,
        })
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [pointsKey, visible, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!visible) { setMoved(null); setReady(false) } }, [visible])

  const onRegionChangeComplete = (region, details) => {
    // Only the buyer's own pan / zoom (or + / −) offers Search this area; framing the pins does not.
    if (details?.isGesture || zoomedByButton.current) setMoved(regionToArea(region))
    zoomedByButton.current = false
  }
  const zoomBy = async (step) => {
    try {
      const camera = await map.current?.getCamera()
      if (camera?.zoom == null) return
      zoomedByButton.current = true
      map.current.animateCamera({ zoom: Math.min(20, Math.max(3, camera.zoom + step)) }, { duration: 250 })
    } catch {
      zoomedByButton.current = false
    }
  }
  const searchArea = () => {
    if (!moved || searching) return
    onSearchArea(moved)
    setMoved(null)
  }

  const noneText = !points.length ? t(area && !listings.length ? 'property.map.noneInArea' : 'property.map.noneOnPage') : ''

  return (
    <Modal visible={visible} animationType="slide" hardwareAccelerated onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={8} style={styles.headerButton} accessibilityLabel={t('dash.common.back')}>
            <ArrowLeft size={20} color={COLORS.slate[700]} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>{t('property.map.mapView')}</Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {listings.length === 1 ? t('property.buy.countOne') : t('property.buy.count', { count: listings.length })}
            </Text>
          </View>
          {searching ? <ActivityIndicator color={COLORS.brand[700]} /> : null}
        </View>

        <View style={styles.mapWrap}>
          <MapView
            ref={map}
            provider={MAP_PROVIDER}
            userInterfaceStyle={mapStyleMode()}
            style={styles.fill}
            initialRegion={area ? areaToRegion(area) : INDIA}
            onMapReady={() => setReady(true)}
            onRegionChangeComplete={onRegionChangeComplete}
            // The Google logo stays visible above the nav bar and above an open card.
            mapPadding={{ top: 0, right: 0, bottom: insets.bottom + (selected ? 120 : openGroup ? 250 : 0), left: 0 }}
            onPress={() => { setSelectedId(null); setGroupKey(null) }}
            toolbarEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
          >
            {groups.map((group) => {
              const one = group.listings.length === 1
              const cheapest = Math.min(...group.listings.map((listing) => Number(listing.price) || 0))
              const isSelected = one ? group.listings[0].id === selectedId : group.key === groupKey
              return (
                <Marker
                  // A new key when selected: Android redraws the marker's picture (green when chosen).
                  key={`${group.key}-${isSelected ? 'on' : 'off'}`}
                  coordinate={group.coordinate}
                  tracksViewChanges={tracks}
                  anchor={{ x: 0.5, y: 1 }}
                  zIndex={isSelected ? 10 : 1}
                  onPress={(event) => {
                    event.stopPropagation?.()
                    if (one) { setGroupKey(null); setSelectedId(group.listings[0].id) } else { setSelectedId(null); setGroupKey(group.key) }
                  }}
                  accessibilityLabel={one
                    ? t('property.map.pinLabel', { title: td(group.listings[0].title), price: compactPriceText(t, group.listings[0]) })
                    : t('property.map.groupLabel', { count: group.listings.length, price: compactPriceText(t, group.listings[0], cheapest) })}
                >
                  <PricePin
                    group={!one}
                    selected={isSelected}
                    label={one ? compactPriceText(t, group.listings[0]) : `${group.listings.length} · ${compactPriceText(t, group.listings[0], cheapest)}`}
                  />
                </Marker>
              )
            })}
          </MapView>

          {/* On top: the note about unplaced listings, then Search this area. */}
          <View pointerEvents="box-none" style={styles.topOverlay}>
            {missing > 0 && points.length ? (
              <View style={styles.banner}>
                <Info size={14} color={COLORS.slate[600]} />
                <Text style={styles.bannerText}>{t(missing === 1 ? 'property.map.missingOne' : 'property.map.missing', { count: missing, total: listings.length })}</Text>
              </View>
            ) : null}
            {moved ? (
              <Pressable onPress={searchArea} disabled={searching} style={({ pressed }) => [styles.areaButton, pressed ? { opacity: 0.85 } : null]} accessibilityRole="button">
                {searching ? <ActivityIndicator size="small" color="#ffffff" /> : <Search size={15} color="#ffffff" />}
                <Text style={styles.areaText}>{t('property.map.searchArea')}</Text>
              </Pressable>
            ) : null}
          </View>

          {/* + / − like the web's zoom buttons, above any open card. */}
          <View style={[styles.zoom, { bottom: Math.max(insets.bottom, 12) + (selected ? 120 : openGroup ? 300 : 12) }]}>
            <Pressable onPress={() => zoomBy(1)} accessibilityRole="button" accessibilityLabel={t('property.map.zoomIn')} style={({ pressed }) => [styles.zoomButton, pressed ? styles.zoomPressed : null]}>
              <Plus size={18} color={COLORS.slate[700]} />
            </Pressable>
            <View style={styles.zoomLine} />
            <Pressable onPress={() => zoomBy(-1)} accessibilityRole="button" accessibilityLabel={t('property.map.zoomOut')} style={({ pressed }) => [styles.zoomButton, pressed ? styles.zoomPressed : null]}>
              <Minus size={18} color={COLORS.slate[700]} />
            </Pressable>
          </View>

          {noneText ? (
            <View pointerEvents="none" style={styles.noneWrap}>
              <View style={styles.none}><Text style={styles.noneText}>{noneText}</Text></View>
            </View>
          ) : null}

          {/* At the bottom: a listing's preview, or a group's list. */}
          <View pointerEvents="box-none" style={[styles.bottomOverlay, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            {selected ? (
              <PreviewCard listing={selected} onOpen={onOpenListing} onClose={() => setSelectedId(null)} />
            ) : openGroup ? (
              <View style={styles.groupCard}>
                <View style={styles.groupHead}>
                  <Text style={styles.groupTitle}>{t('property.map.groupTitle', { count: openGroup.listings.length })}</Text>
                  <Pressable onPress={() => setGroupKey(null)} hitSlop={10} accessibilityLabel={t('dash.common.close')}>
                    <X size={16} color={COLORS.slate[500]} />
                  </Pressable>
                </View>
                <FlatList
                  data={openGroup.listings}
                  keyExtractor={(listing) => String(listing.id)}
                  style={{ maxHeight: 230 }}
                  renderItem={({ item }) => (
                    <Pressable onPress={() => setSelectedId(item.id)} style={({ pressed }) => [styles.groupRow, pressed ? { opacity: 0.6 } : null]}>
                      <Text style={styles.groupPrice}>{compactPriceText(t, item)}</Text>
                      <Text style={styles.groupName} numberOfLines={1}>{td(item.title)}</Text>
                    </Pressable>
                  )}
                />
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = createStyles((c) => ({
  fill: { flex: 1 },
  screen: { flex: 1, backgroundColor: c.canvas },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: c.card, borderBottomWidth: 1, borderColor: c.border },
  headerButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  headerSub: { marginTop: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.textMuted },
  mapWrap: { flex: 1 },

  pinWrap: { alignItems: 'center' },
  pin: { borderRadius: 999, borderWidth: 1.5, borderColor: GREEN, backgroundColor: '#ffffff', paddingHorizontal: 9, paddingVertical: 4 },
  pinGroup: { backgroundColor: '#ecfdf3' },
  pinSelected: { backgroundColor: GREEN },
  pinText: { fontSize: 12, fontWeight: '700', color: GREEN },
  pinTextSelected: { color: '#ffffff' },
  pinTail: { width: 0, height: 0, marginTop: -1, borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 6, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: GREEN },
  pinTailSelected: { borderTopColor: GREEN },

  topOverlay: { position: 'absolute', top: 12, left: 12, right: 12, alignItems: 'center', gap: 8 },
  banner: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, backgroundColor: c.card, paddingHorizontal: 12, paddingVertical: 8, elevation: 3, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  bannerText: { flex: 1, fontSize: 12, lineHeight: 16, fontFamily: 'Inter_500Medium', color: c.textMuted },
  areaButton: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 999, backgroundColor: GREEN, paddingHorizontal: 16, paddingVertical: 10, elevation: 5, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  areaText: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: '#ffffff' },
  noneWrap: { position: 'absolute', top: 0, bottom: 0, left: 24, right: 24, alignItems: 'center', justifyContent: 'center' },
  none: { borderRadius: 14, backgroundColor: c.card, padding: 14, elevation: 3, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 6 },
  noneText: { textAlign: 'center', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_500Medium', color: c.textMuted },

  bottomOverlay: { position: 'absolute', left: 12, right: 12, bottom: 0 },
  zoom: { position: 'absolute', right: 12, overflow: 'hidden', borderRadius: 12, backgroundColor: c.card, elevation: 4, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  zoomButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  zoomPressed: { backgroundColor: c.brandSoft },
  zoomLine: { height: 1, marginHorizontal: 8, backgroundColor: c.border },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, backgroundColor: c.card, padding: 10, elevation: 6, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  previewImage: { width: 86, height: 86, borderRadius: 12, backgroundColor: c.muted },
  previewEmpty: { alignItems: 'center', justifyContent: 'center' },
  previewPrice: { fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: c.brandTextStrong },
  previewTitle: { marginTop: 2, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text },
  previewPlace: { marginTop: 2, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.textMuted },
  previewActions: { marginTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  previewLink: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: COLORS.brand[700] },
  mapsButton: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: c.brandSoft, paddingHorizontal: 9, paddingVertical: 4 },
  mapsText: { fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.brandTextStrong },
  previewClose: { position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: c.muted },
  groupCard: { borderRadius: 18, backgroundColor: c.card, padding: 14, elevation: 6, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  groupHead: { marginBottom: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  groupTitle: { fontSize: 15, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderColor: c.borderSoft },
  groupPrice: { minWidth: 64, fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.brandTextStrong },
  groupName: { flex: 1, fontSize: 13.5, fontFamily: 'Inter_500Medium', color: c.text },
}))
