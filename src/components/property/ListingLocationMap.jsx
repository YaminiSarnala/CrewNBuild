// A listing's place on the property page: a small map of the point the server
// sent. The seller (and a buyer whose request was accepted) gets the exact
// point; everyone else an approximate one, drawn with its ~1 km circle. Nothing
// here makes a point more exact than the server sent.
import { Linking, Platform, Pressable, Text, View } from 'react-native'
import * as Location from 'expo-location'
import MapView, { Circle, Marker } from 'react-native-maps'
import { MapPinned, Navigation } from 'lucide-react-native'
import { MAP_PROVIDER, mapStyleMode } from './LocationPicker'
import { useLanguage } from '../../i18n/LanguageContext'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const GREEN = '#126b45'

/** The point a listing can be shown at, or null. */
export function listingPoint(listing) {
  const point = listing?.location
  const latitude = Number(point?.latitude)
  const longitude = Number(point?.longitude)
  if (!point || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  return { latitude, longitude, exact: point.precision === 'EXACT', radius: Number(point.radius_m) || 1000 }
}

// The words for a place: the listing's own address when it has one, else the
// street / area / city the phone finds for the point ('' when neither).
async function placeWords(point, listing) {
  const typed = [listing?.address, listing?.city, listing?.state, listing?.pincode]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .filter((part, index, all) => all.indexOf(part) === index)
  if (typed.length > 1) return typed.join(', ')
  try {
    const [found] = await Location.reverseGeocodeAsync({ latitude: point.latitude, longitude: point.longitude })
    if (found) {
      const street = point.exact ? [found.streetNumber, found.street].filter(Boolean).join(' ') : ''
      const parts = [street, found.district || found.name, found.city || found.subregion, [found.region, found.postalCode].filter(Boolean).join(' ')]
        .filter(Boolean)
        .filter((part, index, all) => all.indexOf(part) === index)
      if (parts.length) return parts.join(', ')
    }
  } catch {
    // No lookup: the typed parts, or the coordinates alone.
  }
  return typed.join(', ')
}

/**
 * Opens the place in Google Maps (the app when installed, else the browser),
 * named by its street / area / city rather than coordinates. Android: the pin
 * stays on the point and carries the name. iOS: Google Maps is searched by the
 * name. An approximate point (~1 km, what buyers get) is shown as its area.
 */
export async function openInGoogleMaps(point, listing) {
  if (!point) return
  const where = `${point.latitude},${point.longitude}`
  // The phone's address lookup can be slow on a weak network: wait at most 2.5 s,
  // then go with the typed address or the coordinates, so the tap always opens something.
  const words = await Promise.race([
    placeWords(point, listing),
    new Promise((resolve) => setTimeout(() => resolve(''), 2500)),
  ])
  const label = [listing?.title, words].map((part) => String(part || '').trim()).filter(Boolean).join(' – ').replace(/[()]/g, ' ')
  const query = encodeURIComponent(words || where)
  const tries = []
  if (Platform.OS === 'android') tries.push(`geo:${where}?q=${where}(${encodeURIComponent(label || where)})`)
  // iOS: the Google Maps app itself when installed (opening it needs no Info.plist
  // entry; it fails when the app is missing), else Google Maps in the browser.
  if (Platform.OS === 'ios') tries.push(`comgooglemaps://?q=${query}&center=${where}&zoom=15`)
  tries.push(`https://www.google.com/maps/search/?api=1&query=${query}`)
  for (const url of tries) {
    try {
      await Linking.openURL(url)
      return
    } catch {
      // Next way.
    }
  }
}

export default function ListingLocationMap({ point, title, listing }) {
  const { t } = useLanguage()
  const delta = point.exact ? 0.006 : 0.03
  return (
    <View>
      <View style={styles.mapBox}>
        <MapView
          provider={MAP_PROVIDER}
          userInterfaceStyle={mapStyleMode()}
          style={styles.fill}
          initialRegion={{ latitude: point.latitude, longitude: point.longitude, latitudeDelta: delta, longitudeDelta: delta }}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
          liteMode
          accessibilityLabel={t(point.exact ? 'property.location.markerExact' : 'property.location.markerApproximate', { title })}
        >
          {!point.exact ? (
            <Circle center={point} radius={point.radius} strokeColor="rgba(18,107,69,0.7)" strokeWidth={2} fillColor="rgba(18,107,69,0.12)" />
          ) : null}
          <Marker coordinate={point} pinColor={GREEN} />
        </MapView>
      </View>
      <View style={styles.noteRow}>
        <MapPinned size={14} color={COLORS.slate[500]} />
        <Text style={styles.note}>{t(point.exact ? 'property.location.exactNote' : 'property.location.approximateNote')}</Text>
        <Pressable onPress={() => openInGoogleMaps(point, listing)} hitSlop={8} style={styles.openButton} accessibilityRole="link">
          <Navigation size={13} color={COLORS.brand[700]} />
          <Text style={styles.openText}>Google Maps</Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = createStyles((c) => ({
  fill: { flex: 1 },
  mapBox: { height: 190, overflow: 'hidden', borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.muted },
  noteRow: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  note: { flex: 1, fontSize: 12.5, lineHeight: 17, fontFamily: 'Inter_500Medium', color: c.textMuted },
  openButton: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: c.brandSoft, paddingHorizontal: 10, paddingVertical: 5 },
  openText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.brandTextStrong },
}))
