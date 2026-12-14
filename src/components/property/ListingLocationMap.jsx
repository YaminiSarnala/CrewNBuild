// A listing's place on the property page: a small map of the point the server
// sent. The seller (and a buyer whose request was accepted) gets the exact
// point; everyone else an approximate one, drawn with its ~1 km circle. Nothing
// here makes a point more exact than the server sent.
import { Linking, Pressable, Text, View } from 'react-native'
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

export default function ListingLocationMap({ point, title }) {
  const { t } = useLanguage()
  const delta = point.exact ? 0.006 : 0.03
  const openMaps = () => {
    const where = `${point.latitude},${point.longitude}`
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${where}`).catch(() => {})
  }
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
        {point.exact ? (
          <Pressable onPress={openMaps} hitSlop={8} style={styles.openButton} accessibilityRole="link">
            <Navigation size={13} color={COLORS.brand[700]} />
            <Text style={styles.openText}>Google Maps</Text>
          </Pressable>
        ) : null}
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
