// The Sell form's "Map location (optional)", as on the web (BuilderTeamSections
// Ra): a pin the seller drops by tapping or dragging on the map, by searching a
// place, or from the phone's current location. Saved as latitude / longitude
// (6 decimals) + location_source MANUAL_PIN | PLACE_SEARCH; Clear removes it.
// The phone's map: Google Maps on both (the web's map), keys in app.json.
import { memo, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Keyboard, Modal, Pressable, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps'
import * as Location from 'expo-location'
import { ArrowLeft, Crosshair, MapPin, Search, Trash2 } from 'lucide-react-native'
import { useLanguage } from '../../i18n/LanguageContext'
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight'
import { COLORS } from '../../theme/tokens'
import { createStyles, currentPalette } from '../../theme/createStyles'

export const MANUAL_PIN = 'MANUAL_PIN'
export const PLACE_SEARCH = 'PLACE_SEARCH'
const round6 = (n) => Math.round(Number(n) * 1e6) / 1e6

/**
 * The place name for a pin ("Gachibowli, Hyderabad, Telangana 500032"), looked up
 * on the phone for display only (nothing about it is saved); '' until found or
 * when the lookup fails, so the coordinates show instead.
 */
function usePlaceName(point) {
  const [name, setName] = useState({ key: '', text: '' })
  const key = point ? `${point.latitude},${point.longitude}` : ''
  useEffect(() => {
    if (!key) return undefined
    let cancelled = false
    const timer = setTimeout(() => {
      Location.reverseGeocodeAsync({ latitude: point.latitude, longitude: point.longitude })
        .then(([address]) => {
          if (cancelled || !address) return
          const area = address.district || address.subregion || address.name
          const city = address.city || address.subregion
          const parts = [area, city, [address.region, address.postalCode].filter(Boolean).join(' ')]
            .filter(Boolean)
            .filter((part, index, all) => all.indexOf(part) === index)
          setName({ key, text: parts.join(', ') })
        })
        .catch(() => {})
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return name.key === key ? name.text : ''
}
const INDIA = { latitude: 20.5937, longitude: 78.9629, latitudeDelta: 18, longitudeDelta: 18 }
const CLOSE = { latitudeDelta: 0.008, longitudeDelta: 0.008 }
// Google Maps on Android and iOS (react-native-maps plugin keys in app.json).
export const MAP_PROVIDER = PROVIDER_GOOGLE
// The map follows the app's own light / dark theme, not the phone's.
export const mapStyleMode = () => (currentPalette().card === '#ffffff' ? 'light' : 'dark')

/** The pin a listing was saved with (only an exact one is editable, as on the web). */
export function listingPin(listing) {
  const location = listing?.location
  if (location?.precision !== 'EXACT' || !Number.isFinite(Number(location.latitude))) return null
  return { latitude: Number(location.latitude), longitude: Number(location.longitude), source: location.source || MANUAL_PIN }
}

/**
 * `value` { latitude, longitude, source } | null; `onChange(next | null)`.
 * `near` (address / pincode / city) centres the map when there is no pin yet.
 */
function LocationPicker({ value, onChange, near }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const sourceText = value?.source === PLACE_SEARCH ? t('property.map.fromSearch') : t('property.map.pinned')
  const placeName = usePlaceName(value)
  return (
    <View style={styles.block}>
      <View style={styles.headRow}>
        <MapPin size={15} color={COLORS.brand[700]} />
        <Text style={styles.headText}>{t('property.map.title')}</Text>
        <Text style={styles.optional}>({t('property.map.optional')})</Text>
      </View>

      {value ? (
        <>
          <Pressable onPress={() => setOpen(true)} style={styles.preview} accessibilityRole="button" accessibilityLabel={t('property.map.change')}>
            <MapView
              provider={MAP_PROVIDER}
              userInterfaceStyle={mapStyleMode()}
              style={styles.fill}
              region={{ ...value, ...CLOSE }}
              liteMode
              scrollEnabled={false}
              zoomEnabled={false}
              rotateEnabled={false}
              pitchEnabled={false}
              toolbarEnabled={false}
              pointerEvents="none"
            >
              <Marker coordinate={value} pinColor="#1a5038" />
            </MapView>
          </Pressable>
          {placeName ? (
            <View style={styles.placeRow}>
              <MapPin size={15} color={COLORS.brand[700]} style={{ marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.placeName}>{placeName}</Text>
                <Text style={styles.coords}>{value.latitude.toFixed(6)}, {value.longitude.toFixed(6)} · {sourceText}</Text>
              </View>
            </View>
          ) : (
            <Text style={styles.note}>{t('property.map.selected', { latitude: value.latitude.toFixed(6), longitude: value.longitude.toFixed(6), source: sourceText })}</Text>
          )}
          <View style={styles.actions}>
            <Pressable onPress={() => setOpen(true)} style={[styles.action, styles.actionMain]}>
              <MapPin size={15} color="#ffffff" />
              <Text style={styles.actionMainText}>{t('property.map.change')}</Text>
            </Pressable>
            <Pressable onPress={() => onChange(null)} style={styles.action}>
              <Trash2 size={15} color="#e11d48" />
              <Text style={styles.actionDangerText}>{t('property.map.clear')}</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <>
          <Text style={styles.note}>{t('property.map.none')}</Text>
          <Pressable onPress={() => setOpen(true)} style={styles.addButton} accessibilityRole="button">
            <MapPin size={17} color={COLORS.brand[700]} />
            <Text style={styles.addText}>{t('property.map.add')}</Text>
          </Pressable>
        </>
      )}

      <MapPickerModal
        visible={open}
        value={value}
        near={near}
        onClose={() => setOpen(false)}
        onDone={(next) => { onChange(next); setOpen(false) }}
      />
    </View>
  )
}

/** Full screen: search, current location, tap / drag to place the pin, Done. */
function MapPickerModal({ visible, value, near, onClose, onDone }) {
  const { t } = useLanguage()
  const insets = useSafeAreaInsets()
  const keyboardHeight = useKeyboardHeight()
  const map = useRef(null)
  const [pin, setPin] = useState(value)
  const pinName = usePlaceName(pin)
  const [query, setQuery] = useState('')
  const [places, setPlaces] = useState([])
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState('')
  const [locating, setLocating] = useState(false)
  const [initial, setInitial] = useState(value ? { ...value, ...CLOSE } : INDIA)

  // Each time it opens: start from the saved pin, or near the typed address.
  useEffect(() => {
    if (!visible) return
    setPin(value)
    setQuery('')
    setPlaces([])
    setMessage('')
    if (value) {
      setInitial({ ...value, ...CLOSE })
      return
    }
    setInitial(INDIA)
    if (!near) return
    Location.geocodeAsync(near)
      .then((found) => {
        const first = found?.[0]
        if (first) map.current?.animateToRegion({ latitude: first.latitude, longitude: first.longitude, latitudeDelta: 0.05, longitudeDelta: 0.05 }, 500)
      })
      .catch(() => {})
  }, [visible]) // eslint-disable-line react-hooks/exhaustive-deps

  const place = (latitude, longitude, source) => {
    const next = { latitude: round6(latitude), longitude: round6(longitude), source }
    setPin(next)
    map.current?.animateToRegion({ latitude, longitude, ...CLOSE }, 450)
  }

  const search = async () => {
    const term = query.trim()
    if (term.length < 2) return
    Keyboard.dismiss()
    setSearching(true)
    setMessage('')
    try {
      const found = (await Location.geocodeAsync(term)).slice(0, 4)
      const named = await Promise.all(found.map(async (spot) => {
        try {
          const [address] = await Location.reverseGeocodeAsync(spot)
          const label = address ? [address.name, address.district || address.subregion, address.city, address.region, address.postalCode].filter(Boolean).filter((part, index, all) => all.indexOf(part) === index).join(', ') : ''
          return { ...spot, label: label || `${spot.latitude.toFixed(5)}, ${spot.longitude.toFixed(5)}` }
        } catch {
          return { ...spot, label: `${spot.latitude.toFixed(5)}, ${spot.longitude.toFixed(5)}` }
        }
      }))
      setPlaces(named)
      if (!named.length) setMessage(t('property.map.searchFailed'))
      if (named.length === 1) {
        place(named[0].latitude, named[0].longitude, PLACE_SEARCH)
        setPlaces([])
      }
    } catch {
      setPlaces([])
      setMessage(t('property.map.searchFailed'))
    } finally {
      setSearching(false)
    }
  }

  const useCurrent = async () => {
    setLocating(true)
    setMessage(t('property.map.locating'))
    try {
      const permission = await Location.requestForegroundPermissionsAsync()
      if (!permission.granted) {
        setMessage(t('property.map.currentDenied'))
        return
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
      place(position.coords.latitude, position.coords.longitude, MANUAL_PIN)
      setMessage(t('property.map.currentFound', { accuracy: Math.round(position.coords.accuracy || 0) }))
    } catch {
      setMessage(t('property.map.currentUnavailable'))
    } finally {
      setLocating(false)
    }
  }

  return (
    <Modal visible={visible} animationType="slide" hardwareAccelerated onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={8} style={styles.headerButton} accessibilityLabel={t('dash.common.back')}>
            <ArrowLeft size={20} color={COLORS.slate[700]} />
          </Pressable>
          <Text style={styles.headerTitle}>{t('property.map.title')}</Text>
        </View>

        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <Search size={16} color={COLORS.slate[400]} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('property.map.searchPlace')}
              placeholderTextColor={COLORS.slate[400]}
              returnKeyType="search"
              onSubmitEditing={search}
              autoCorrect={false}
              style={styles.searchInput}
            />
            {searching ? <ActivityIndicator size="small" color={COLORS.brand[700]} /> : (
              <Pressable onPress={search} hitSlop={8}><Text style={styles.searchGo}>{t('property.buy.search')}</Text></Pressable>
            )}
          </View>
          {places.length > 1 ? (
            <View style={styles.places}>
              <Text style={styles.placesTitle}>{t('property.map.places')}</Text>
              {places.map((spot, index) => (
                <Pressable key={index} onPress={() => { place(spot.latitude, spot.longitude, PLACE_SEARCH); setPlaces([]) }} style={({ pressed }) => [styles.placeRow, pressed ? { opacity: 0.6 } : null]}>
                  <MapPin size={15} color={COLORS.brand[700]} />
                  <Text style={styles.placeText} numberOfLines={2}>{spot.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.mapWrap}>
          <MapView
            ref={map}
            provider={MAP_PROVIDER}
            userInterfaceStyle={mapStyleMode()}
            style={styles.fill}
            initialRegion={initial}
            onPress={(event) => place(event.nativeEvent.coordinate.latitude, event.nativeEvent.coordinate.longitude, MANUAL_PIN)}
            showsUserLocation
            showsMyLocationButton={false}
            toolbarEnabled={false}
          >
            {pin ? (
              <Marker
                coordinate={pin}
                draggable
                pinColor="#1a5038"
                onDragEnd={(event) => place(event.nativeEvent.coordinate.latitude, event.nativeEvent.coordinate.longitude, MANUAL_PIN)}
              />
            ) : null}
          </MapView>
          <Pressable onPress={useCurrent} disabled={locating} style={styles.locateButton} accessibilityLabel={t('property.map.useCurrent')}>
            {locating ? <ActivityIndicator size="small" color={COLORS.brand[700]} /> : <Crosshair size={18} color={COLORS.brand[700]} />}
            <Text style={styles.locateText}>{t('property.map.useCurrent')}</Text>
          </Pressable>
        </View>

        <View style={[styles.footer, { paddingBottom: keyboardHeight ? 12 : Math.max(insets.bottom, 12) }]}>
          {pinName ? (
            <View style={styles.placeRow}>
              <MapPin size={15} color={COLORS.brand[700]} style={{ marginTop: 2 }} />
              <Text style={[styles.pinName, { flex: 1 }]}>{pinName}</Text>
            </View>
          ) : null}
          <Text style={styles.hint}>{message || t('property.map.movePin')}</Text>
          <Pressable onPress={() => onDone(pin)} disabled={!pin} style={[styles.done, !pin ? { opacity: 0.45 } : null]} accessibilityRole="button">
            <Text style={styles.doneText}>{t('ce.done')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const styles = createStyles((c) => ({
  fill: { flex: 1 },
  block: { marginTop: 6 },
  headRow: { marginBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 6 },
  headText: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text },
  optional: { fontSize: 12, fontFamily: 'Inter_400Regular', color: c.textMuted },
  placeRow: { marginBottom: 10, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  placeName: { fontSize: 13.5, lineHeight: 19, fontFamily: 'Inter_600SemiBold', color: c.text },
  coords: { marginTop: 2, fontSize: 11.5, fontFamily: 'Inter_400Regular', color: c.textFaint },
  pinName: { fontSize: 13.5, lineHeight: 19, fontFamily: 'Inter_700Bold', color: c.text },
  note: { marginBottom: 10, fontSize: 12, lineHeight: 17, fontFamily: 'Inter_400Regular', color: c.textFaint },
  preview: { height: 150, marginBottom: 8, overflow: 'hidden', borderRadius: 14, borderWidth: 1, borderColor: c.border },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, height: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  actionMain: { borderColor: '#1a5038', backgroundColor: '#1a5038' },
  actionMainText: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: '#ffffff' },
  actionDangerText: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: '#e11d48' },
  addButton: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: COLORS.brand[500], backgroundColor: c.brandSoft },
  addText: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.brandTextStrong },

  screen: { flex: 1, backgroundColor: c.canvas },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: c.card, borderBottomWidth: 1, borderColor: c.border },
  headerButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  searchWrap: { padding: 12, backgroundColor: c.card, zIndex: 2 },
  searchBox: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.canvas, paddingHorizontal: 14 },
  searchInput: { flex: 1, fontSize: 15, fontFamily: 'Inter_400Regular', color: c.text },
  searchGo: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: COLORS.brand[700] },
  places: { marginTop: 8, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, overflow: 'hidden' },
  placesTitle: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4, fontSize: 11.5, fontFamily: 'Inter_700Bold', color: c.textMuted },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: 1, borderColor: c.borderSoft },
  placeText: { flex: 1, fontSize: 13.5, fontFamily: 'Inter_500Medium', color: c.text },
  mapWrap: { flex: 1 },
  locateButton: { position: 'absolute', right: 12, bottom: 12, height: 40, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 20, backgroundColor: c.card, paddingHorizontal: 14, elevation: 4, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  locateText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.brandTextStrong },
  footer: { gap: 10, borderTopWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 16, paddingTop: 12 },
  hint: { fontSize: 12.5, lineHeight: 18, fontFamily: 'Inter_400Regular', color: c.textMuted },
  done: { height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#1a5038' },
  doneText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#ffffff' },
}))

// The form redraws on every key typed; the map card redraws only when its pin or
// the address it centres on changes (onChange only ever sets the form's pin).
export default memo(LocationPicker, (before, after) => before.value === after.value && before.near === after.near)
