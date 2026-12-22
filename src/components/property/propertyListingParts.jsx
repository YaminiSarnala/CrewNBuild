// Shared by the Buy & Sell list (PropertyBuySellHub) and the full-screen
// listing (PropertyDetailScreen): the label helpers, the status rules and the
// swipeable photo gallery.
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Image } from 'expo-image'
// v5 has only named exports (no default): a default import is undefined.
import { Carousel } from 'react-native-reanimated-carousel'
import { Home } from 'lucide-react-native'
import { imageSource } from '../../api/client'
import { formatNumber } from '../../utils/formatters'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

// Which lifecycle moves are offered per status (the server owns the rule).
export const STATUS_ACTIONS = {
  DRAFT: [{ status: 'LISTED', labelKey: 'property.action.publish', primary: true }],
  LISTED: [
    { status: 'UNDER_OFFER', labelKey: 'property.action.markUnderOffer' },
    { status: 'SOLD', labelKey: 'property.action.markSold' },
    { status: 'WITHDRAWN', labelKey: 'property.action.withdraw' },
  ],
  UNDER_OFFER: [
    { status: 'SOLD', labelKey: 'property.action.markSold' },
    { status: 'LISTED', labelKey: 'property.action.relist' },
    { status: 'WITHDRAWN', labelKey: 'property.action.withdraw' },
  ],
  WITHDRAWN: [{ status: 'LISTED', labelKey: 'property.action.relist', primary: true }],
  SOLD: [],
}
// A listing for rent: let out (RENTED) instead of sold, and listed again once let
// (the same Property ID). The server's rental moves decide.
export const RENT_STATUS_ACTIONS = {
  DRAFT: STATUS_ACTIONS.DRAFT,
  LISTED: [
    { status: 'UNDER_OFFER', labelKey: 'property.action.markUnderOffer' },
    { status: 'RENTED', labelKey: 'property.action.markRented' },
    { status: 'WITHDRAWN', labelKey: 'property.action.withdraw' },
  ],
  UNDER_OFFER: [
    { status: 'RENTED', labelKey: 'property.action.markRented' },
    { status: 'LISTED', labelKey: 'property.action.relist' },
    { status: 'WITHDRAWN', labelKey: 'property.action.withdraw' },
  ],
  WITHDRAWN: STATUS_ACTIONS.WITHDRAWN,
  RENTED: [{ status: 'LISTED', labelKey: 'property.action.listAgain', primary: true }],
}
/** The moves offered for this listing now (a rental's or a sale's). */
export const statusActionsFor = (listing) => (
  (String(listing?.listing_type || '').toUpperCase() === 'RENT' ? RENT_STATUS_ACTIONS : STATUS_ACTIONS)[listing?.status] || []
)
export const STATUS_LABEL_KEYS = {
  DRAFT: 'ui.shared.statusDraft', LISTED: 'ui.shared.statusListed', UNDER_OFFER: 'ui.shared.statusUnderOffer',
  SOLD: 'ui.shared.statusSold', WITHDRAWN: 'ui.shared.statusWithdrawn', RENTED: 'ui.shared.statusRented',
}
export const STATUS_TONES = { DRAFT: '#334155', UNDER_OFFER: '#f59e0b', SOLD: '#0284c7', RENTED: '#7c3aed', WITHDRAWN: '#e11d48', LISTED: '#059669' }
const FACING_KEYS = {
  EAST: 'ui.owner.facingEast', WEST: 'ui.owner.facingWest', NORTH: 'ui.owner.facingNorth', SOUTH: 'ui.owner.facingSouth',
  NORTH_EAST: 'ui.owner.facingNorthEast', NORTH_WEST: 'ui.owner.facingNorthWest', SOUTH_EAST: 'ui.owner.facingSouthEast', SOUTH_WEST: 'ui.owner.facingSouthWest',
}
export const SELLER_ROLE_KEYS = { OWNER: 'role.owner', CONTRACTOR: 'role.contractor', BUILDER: 'role.contractor', SUPPLIER: 'role.supplier', ENGINEER: 'role.engineer' }

// ---------------------------------------------------------------- labels (web PropertyCard helpers)

export const readableCode = (value) => String(value || '').replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())
export function codeLabel(t, prefix, value, td) {
  if (!value) return ''
  const key = `${prefix}.${value}`
  const label = t(key)
  return label !== key ? label : td(readableCode(value))
}
export const facingLabel = (t, value, td) => (!value ? '' : FACING_KEYS[value] ? t(FACING_KEYS[value]) : td(readableCode(value)))
export const listingBedrooms = (listing) => (listing?.property_type === 'PLOT' ? 0 : Number(listing?.bedrooms || 0))
export const bhkLabel = (listing, t) => (listingBedrooms(listing) > 0 ? t('ui.owner.bhk', { count: listingBedrooms(listing) }) : '')
export function areaLabel(listing, t) {
  const value = [listing?.built_up_area, listing?.carpet_area, listing?.land_area].map(Number).find((n) => n > 0)
  return value ? `${formatNumber(value)} ${t('property.sqft')}` : ''
}
export const coverOf = (listing) => listing?.cover_image_url || listing?.images?.[0]?.image_url || ''
export function galleryOf(listing) {
  return [listing?.cover_image_url, ...(listing?.images || []).map((image) => image.image_url)]
    .filter((url, index, all) => url && all.indexOf(url) === index)
}

// ---------------------------------------------------------------- photo gallery

/**
 * The listing's photos as a swipeable carousel (react-native-reanimated-carousel):
 * one photo at a time, with dots and an "n / total" counter. Only a sideways
 * swipe moves it, so the page around it still scrolls up and down.
 * `onPressPhoto(index)` is called with the photo tapped.
 */
// `bottomInset`: room left at the bottom for something drawn over the photos (the
// property page's rounded panel), so the dots and counter stay visible.
// `lazy` (list cards): only the cover photo is drawn until the card is touched;
// the swipeable gallery is mounted then. A list of many cards stays light.
export function PhotoCarousel({ images, height, onPressPhoto, showCounter = true, bottomInset = 0, lazy = false, children }) {
  const [width, setWidth] = useState(0)
  const [index, setIndex] = useState(0)
  const [awake, setAwake] = useState(!lazy)
  const count = images.length

  if (!count) {
    return (
      <View style={[styles.empty, { height }]}>
        <Home size={36} color={COLORS.slate[300]} strokeWidth={1.5} />
        {children}
      </View>
    )
  }
  return (
    <View
      style={{ height }}
      onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}
      onTouchStart={!awake && count > 1 ? () => setAwake(true) : undefined}
    >
      {width && !awake ? (
        <Pressable onPress={() => onPressPhoto?.(0)} style={({ pressed }) => [{ width, height }, pressed ? styles.photoPressed : null]}>
          <Image source={imageSource(images[0])} style={styles.fill} contentFit="cover" transition={150} recyclingKey={images[0]} />
        </Pressable>
      ) : width ? (
        <Carousel
          width={width}
          height={height}
          data={images}
          // Only the photo on show and its neighbours are mounted. Without this every
          // photo of every card is decoded at once: a Buy list of 24 cards held ~200
          // photos (+1.5 GB) and froze the screen for seconds.
          renderWindowSize={3}
          loop={false}
          scrollEnabled={count > 1}
          onSnapToItem={setIndex}
          onConfigurePanGesture={(gesture) => {
            'worklet'
            gesture.activeOffsetX([-12, 12])
          }}
          renderItem={({ item, index: position }) => (
            <Pressable onPress={() => onPressPhoto?.(position)} style={({ pressed }) => [{ width, height }, pressed ? styles.photoPressed : null]}>
              <Image source={imageSource(item)} style={styles.fill} contentFit="cover" transition={150} />
            </Pressable>
          )}
        />
      ) : null}
      {children}
      {count > 1 ? (
        <View pointerEvents="none" style={[styles.dots, bottomInset ? { bottom: 10 + bottomInset } : null]}>
          {images.slice(0, 8).map((url, position) => (
            <View key={`${position}-${url}`} style={[styles.dot, position === Math.min(index, 7) ? styles.dotOn : null]} />
          ))}
        </View>
      ) : null}
      {showCounter && count > 1 ? (
        <View pointerEvents="none" style={[styles.counter, bottomInset ? { bottom: 10 + bottomInset } : null]}>
          <Text style={styles.counterText}>{`${index + 1} / ${count}`}</Text>
        </View>
      ) : null}
    </View>
  )
}

const styles = createStyles((c) => ({
  photoPressed: { opacity: 0.8 },
  fill: { width: '100%', height: '100%' },
  empty: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.sunken || c.borderSoft },
  dots: { position: 'absolute', bottom: 10, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotOn: { width: 18, backgroundColor: '#ffffff' },
  counter: { position: 'absolute', right: 12, bottom: 10, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 9, paddingVertical: 3 },
  counterText: { color: '#ffffff', fontSize: 11.5, fontFamily: 'Inter_700Bold' },
}))
