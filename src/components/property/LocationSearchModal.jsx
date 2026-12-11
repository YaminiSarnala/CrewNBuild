// Buy → the search page (full screen): a city, and up to 3 localities, societies
// or landmarks picked from the server's suggestions (GET
// /property-listings/localities), then Search. Picking a place while no city is
// chosen takes its city (web). The city list is the web's: the major cities +
// any with listings, the person's own city first, with a search box.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowLeft, Check, ChevronRight, MapPin, Search, X } from 'lucide-react-native'
import { fetchPropertyLocalities } from '../../api/properties'
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight'
import { useLanguage } from '../../i18n/LanguageContext'
import { canonicalCity } from '../../utils/propertyCities'
import { MAX_LOCALITIES } from './buySearch'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const sameKey = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()

/**
 * `value` { city, localities: [{ name, pincode, label }] }; `cities` the city
 * list (cityOptions); `onSearch(value)` with the new choice.
 */
export default function LocationSearchModal({ visible, value, cities, onSearch, onClose }) {
  const { t, td } = useLanguage()
  const insets = useSafeAreaInsets()
  const keyboardHeight = useKeyboardHeight()
  const [city, setCity] = useState('')
  const [places, setPlaces] = useState([])
  const [view, setView] = useState('main') // 'main' | 'city'
  const [query, setQuery] = useState('')
  const [cityQuery, setCityQuery] = useState('')
  const [suggest, setSuggest] = useState({ loading: false, items: [], indiaPostDown: false, asked: '' })
  const request = useRef(0)

  // Start from the current search each time the page opens.
  useEffect(() => {
    if (!visible) return
    setCity(value.city || '')
    setPlaces(value.localities || [])
    setView('main')
    setQuery('')
    setCityQuery('')
    setSuggest({ loading: false, items: [], indiaPostDown: false, asked: '' })
  }, [visible]) // eslint-disable-line react-hooks/exhaustive-deps

  // Suggestions once 2+ letters are typed, after a short pause (web: 250 ms).
  useEffect(() => {
    const term = query.trim()
    if (term.length < 2) {
      setSuggest({ loading: false, items: [], indiaPostDown: false, asked: '' })
      return undefined
    }
    const id = ++request.current
    setSuggest((current) => ({ ...current, loading: true }))
    const timer = setTimeout(async () => {
      try {
        const data = await fetchPropertyLocalities(term, city)
        if (id !== request.current) return
        setSuggest({ loading: false, items: Array.isArray(data?.suggestions) ? data.suggestions : [], indiaPostDown: data?.india_post === 'unavailable', asked: term })
      } catch {
        if (id === request.current) setSuggest({ loading: false, items: [], indiaPostDown: false, asked: term })
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [query, city])

  const full = places.length >= MAX_LOCALITIES
  const pick = (item) => {
    const name = String(item.locality || item.label || '').slice(0, 80)
    if (!name || full || places.some((place) => sameKey(place.name, name) && String(place.pincode || '') === String(item.pincode || ''))) return
    setPlaces((current) => [...current, { name, pincode: item.pincode || '', label: item.label || name }])
    if (!city && item.city) setCity(canonicalCity(item.city))
    setQuery('')
  }

  const shownCities = useMemo(() => {
    const term = cityQuery.trim().toLowerCase()
    return term ? cities.filter((name) => name.toLowerCase().includes(term)) : cities
  }, [cities, cityQuery])

  const submit = () => onSearch({ city, localities: places })

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={view === 'city' ? () => setView('main') : onClose}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Pressable onPress={view === 'city' ? () => setView('main') : onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('dash.common.back')} style={styles.headerButton}>
            <ArrowLeft size={20} color={COLORS.slate[700]} />
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>{view === 'city' ? t('property.buy.city') : t('property.buy.searchLabel')}</Text>
        </View>

        {view === 'city' ? (
          <>
            <View style={styles.searchBox}>
              <Search size={16} color={COLORS.slate[400]} />
              <TextInput
                value={cityQuery}
                onChangeText={setCityQuery}
                placeholder={t('property.buy.city')}
                placeholderTextColor={COLORS.slate[400]}
                autoFocus
                autoCorrect={false}
                style={styles.searchInput}
              />
            </View>
            <FlatList
              data={cityQuery.trim() ? shownCities : ['', ...shownCities]}
              keyExtractor={(item) => item || 'all'}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
              renderItem={({ item }) => {
                const on = item === city
                return (
                  <Pressable onPress={() => { setCity(item); setView('main') }} style={({ pressed }) => [styles.cityRow, pressed ? styles.rowPressed : null]}>
                    <MapPin size={16} color={on ? COLORS.brand[700] : COLORS.slate[400]} />
                    <Text style={[styles.cityText, on ? styles.cityTextOn : null]}>{item ? td(item) : t('property.buy.allCities')}</Text>
                    {on ? <Check size={17} color={COLORS.brand[700]} /> : null}
                  </Pressable>
                )
              }}
            />
          </>
        ) : (
          <>
            <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>{t('property.buy.city')}</Text>
              <Pressable onPress={() => setView('city')} accessibilityRole="button" style={styles.cityField}>
                <MapPin size={18} color={COLORS.brand[700]} />
                <Text style={[styles.cityFieldText, !city ? styles.placeholder : null]} numberOfLines={1}>{city ? td(city) : t('property.buy.allCities')}</Text>
                <ChevronRight size={18} color={COLORS.slate[400]} />
              </Pressable>

              <Text style={[styles.label, { marginTop: 22 }]}>{t('property.buy.chosenLocalities')}</Text>
              {places.length ? (
                <View style={styles.chips}>
                  {places.map((place) => (
                    <View key={`${place.name}|${place.pincode}`} style={styles.chip}>
                      <Text style={styles.chipText} numberOfLines={1}>{td(place.name)}{place.pincode ? ` · ${place.pincode}` : ''}</Text>
                      <Pressable
                        onPress={() => setPlaces((current) => current.filter((item) => item !== place))}
                        hitSlop={8}
                        accessibilityLabel={t('property.buy.removeLocality', { name: place.name })}
                      >
                        <X size={14} color={COLORS.brand[800]} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}

              <View style={[styles.searchBox, styles.localityBox, full ? styles.disabled : null]}>
                <Search size={16} color={COLORS.slate[400]} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  editable={!full}
                  maxLength={60}
                  placeholder={full ? t('property.buy.maxReached') : t('property.buy.searchPh')}
                  placeholderTextColor={COLORS.slate[400]}
                  autoCorrect={false}
                  returnKeyType="search"
                  onSubmitEditing={() => suggest.items[0] ? pick(suggest.items[0]) : null}
                  style={styles.searchInput}
                />
                {suggest.loading ? <ActivityIndicator size="small" color={COLORS.brand[700]} /> : null}
              </View>
              <Text style={styles.hint}>{full ? t('property.buy.maxReached') : t('property.buy.searchHint', { count: MAX_LOCALITIES })}</Text>

              {query.trim().length >= 2 && !suggest.loading ? (
                <View style={styles.suggestions}>
                  {suggest.items.length ? suggest.items.map((item, index) => (
                    <Pressable key={`${item.locality}|${item.pincode}|${index}`} onPress={() => pick(item)} style={({ pressed }) => [styles.suggestion, pressed ? styles.rowPressed : null]}>
                      <View style={styles.suggestionIcon}><MapPin size={15} color={COLORS.brand[700]} /></View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.suggestionTitle} numberOfLines={1}>{td(item.locality || item.label)}</Text>
                        <Text style={styles.suggestionSub} numberOfLines={1}>{[item.city && td(item.city), item.pincode].filter(Boolean).join(' · ')}</Text>
                      </View>
                    </Pressable>
                  )) : suggest.asked ? (
                    <Text style={styles.empty}>{t('property.buy.noSuggestions')}</Text>
                  ) : null}
                  {suggest.indiaPostDown ? <Text style={styles.hint}>{t('property.buy.indiaPostDown')}</Text> : null}
                </View>
              ) : null}
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: keyboardHeight ? 12 : Math.max(insets.bottom, 12), marginBottom: keyboardHeight }]}>
              <Pressable onPress={submit} accessibilityRole="button" style={({ pressed }) => [styles.searchButton, pressed ? { opacity: 0.85 } : null]}>
                <Search size={18} color="#ffffff" />
                <Text style={styles.searchButtonText}>{t('property.buy.search')}</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </Modal>
  )
}

const styles = createStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.canvas },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.border, backgroundColor: c.card },
  headerButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  body: { padding: 16 },
  label: { marginBottom: 8, fontSize: 12.5, fontFamily: 'Inter_700Bold', letterSpacing: 0.3, color: c.textSecondary },
  cityField: { height: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 14 },
  cityFieldText: { flex: 1, fontSize: 15, fontFamily: 'Inter_600SemiBold', color: c.text },
  placeholder: { color: c.textMuted },
  chips: { marginBottom: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: c.brandSoft, paddingLeft: 12, paddingRight: 10, paddingVertical: 7 },
  chipText: { flexShrink: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.brandTextStrong },
  searchBox: { margin: 16, marginBottom: 8, height: 50, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 14 },
  localityBox: { margin: 0, marginBottom: 6 },
  disabled: { opacity: 0.6 },
  searchInput: { flex: 1, fontSize: 15, fontFamily: 'Inter_400Regular', color: c.text },
  hint: { marginTop: 2, fontSize: 12, lineHeight: 17, fontFamily: 'Inter_400Regular', color: c.textFaint },
  suggestions: { marginTop: 12, overflow: 'hidden', borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.borderSoft },
  suggestionIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  suggestionTitle: { fontSize: 14.5, fontFamily: 'Inter_600SemiBold', color: c.text },
  suggestionSub: { marginTop: 1, fontSize: 12, fontFamily: 'Inter_400Regular', color: c.textMuted },
  empty: { padding: 16, fontSize: 13.5, fontFamily: 'Inter_400Regular', color: c.textMuted },
  rowPressed: { backgroundColor: c.brandSoft },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderColor: c.borderSoft },
  cityText: { flex: 1, fontSize: 15, fontFamily: 'Inter_500Medium', color: c.text },
  cityTextOn: { fontFamily: 'Inter_700Bold', color: c.brandTextStrong },
  footer: { borderTopWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 16, paddingTop: 12 },
  searchButton: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, backgroundColor: '#1a5038' },
  searchButtonText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#ffffff' },
}))
