// Buy → the search bar, used in place (no page change):
//   [📍 City ▾] [🔍 type a locality, society, landmark, PIN or Property ID  ✕]
//   chosen places as chips (✕ removes one and searches again)
//   suggestions right under the box (skeleton while they load)
// Picking a suggestion adds it and searches at once. The keyboard's search key
// reads what is typed (web LocalitySearchBar): a Property ID opens that
// property; a 6-digit PIN or a name of 2+ letters becomes a place; any other run
// of digits is refused as a PIN. Picking a place while no city is chosen takes
// its city (web).
import { useEffect, useRef, useState } from 'react'
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native'
import { ChevronDown, MapPin, Search, X } from 'lucide-react-native'
import { fetchPropertyLocalities } from '../../api/properties'
import { useLanguage } from '../../i18n/LanguageContext'
import { canonicalCity } from '../../utils/propertyCities'
import { MAX_LOCALITIES, isPinCode, typedPropertyId } from './buySearch'
import { SuggestionsSkeleton } from './PropertySkeletons'
import CityPickerModal from './CityPickerModal'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const sameKey = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()
const samePlace = (a, b) => sameKey(a.name, b.name) && String(a.pincode || '') === String(b.pincode || '')

/**
 * `city` / `localities` the current search; `cities` the city list;
 * `onChange({ city, localities })` runs the search; `onPropertyId(id)`.
 */
export default function InlinePlaceSearch({ city, localities, cities, onChange, onPropertyId, listingType = 'SALE' }) {
  const { t, td } = useLanguage()
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const [cityOpen, setCityOpen] = useState(false)
  const [problem, setProblem] = useState('')
  const [suggest, setSuggest] = useState({ loading: false, items: [], indiaPostDown: false, asked: '' })
  const request = useRef(0)
  const input = useRef(null)
  const full = localities.length >= MAX_LOCALITIES

  // Suggestions once 2+ letters are typed, after a short pause (web: 250 ms).
  useEffect(() => {
    const term = query.trim()
    if (term.length < 2 || typedPropertyId(term) || /^\d+$/.test(term)) {
      request.current += 1
      setSuggest({ loading: false, items: [], indiaPostDown: false, asked: '' })
      return undefined
    }
    const id = ++request.current
    setSuggest((current) => ({ ...current, loading: true }))
    const timer = setTimeout(async () => {
      try {
        // The Rent tab suggests places that have listings for rent.
        const data = await fetchPropertyLocalities(term, city, listingType)
        if (id !== request.current) return
        setSuggest({ loading: false, items: Array.isArray(data?.suggestions) ? data.suggestions : [], indiaPostDown: data?.india_post === 'unavailable', asked: term })
      } catch {
        if (id === request.current) setSuggest({ loading: false, items: [], indiaPostDown: false, asked: term })
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [query, city, listingType])

  const done = (next) => {
    setQuery('')
    setProblem('')
    Keyboard.dismiss()
    onChange(next)
  }

  const pick = (item) => {
    const name = String(item.locality || item.label || '').slice(0, 80)
    const place = { name, pincode: item.pincode || '', label: item.label || name }
    if (!name || full) return
    const next = localities.some((chosen) => samePlace(chosen, place)) ? localities : [...localities, place]
    done({ city: city || (item.city ? canonicalCity(item.city) : ''), localities: next })
  }

  const submit = () => {
    const typed = query.replace(/\s+/g, ' ').trim()
    setProblem('')
    if (!typed) return
    const propertyId = typedPropertyId(typed)
    if (propertyId) {
      setQuery('')
      Keyboard.dismiss()
      onPropertyId?.(propertyId)
      return
    }
    if (/^\d+$/.test(typed) && !isPinCode(typed)) {
      setProblem(t('property.buy.badPin'))
      return
    }
    if (typed.length < 2 || full) return
    const place = { name: typed.slice(0, 80), pincode: isPinCode(typed) ? typed : '', label: typed }
    done({ city, localities: localities.some((chosen) => samePlace(chosen, place)) ? localities : [...localities, place] })
  }

  const showSuggestions = focused && query.trim().length >= 2 && !typedPropertyId(query) && !/^\d+$/.test(query.trim())

  return (
    <View>
      <View style={styles.bar}>
        {/* City ▾ */}
        <Pressable onPress={() => setCityOpen(true)} accessibilityRole="button" accessibilityLabel={t('property.buy.city')} style={({ pressed }) => [styles.city, pressed ? { opacity: 0.75 } : null]}>
          <MapPin size={15} color={COLORS.brand[700]} />
          <Text style={styles.cityText} numberOfLines={1}>{city ? td(city) : t('property.buy.allCities')}</Text>
          <ChevronDown size={15} color={COLORS.slate[500]} />
        </Pressable>

        {/* Type right here */}
        <Pressable onPress={() => input.current?.focus()} style={[styles.box, focused ? styles.boxFocused : null]}>
          <Search size={16} color={focused ? COLORS.brand[700] : COLORS.slate[400]} />
          <TextInput
            ref={input}
            value={query}
            onChangeText={(text) => { setQuery(text); setProblem('') }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            editable={!full}
            maxLength={60}
            placeholder={full ? t('property.buy.maxReached') : t('property.buy.searchPh')}
            placeholderTextColor={COLORS.slate[400]}
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={submit}
            style={styles.input}
          />
          {query ? (
            <Pressable onPress={() => { setQuery(''); setProblem('') }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('property.buy.clearAll')} style={styles.inputClear}>
              <X size={13} color="#ffffff" />
            </Pressable>
          ) : null}
        </Pressable>
      </View>

      {problem ? <Text style={styles.problem}>{problem}</Text> : null}

      {/* Suggestions right under the box */}
      {showSuggestions ? (
        suggest.loading ? <SuggestionsSkeleton /> : suggest.asked ? (
          <View style={styles.suggestions}>
            {suggest.items.length ? suggest.items.slice(0, 6).map((item, index) => (
              <Pressable
                key={`${item.locality}|${item.pincode}|${index}`}
                onPress={() => pick(item)}
                style={({ pressed }) => [styles.suggestion, index ? styles.suggestionLine : null, pressed ? styles.pressed : null]}
              >
                <View style={styles.suggestionIcon}><MapPin size={14} color={COLORS.brand[700]} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.suggestionTitle} numberOfLines={1}>{td(item.locality || item.label)}</Text>
                  <Text style={styles.suggestionSub} numberOfLines={1}>{[item.city && td(item.city), item.pincode].filter(Boolean).join(' · ')}</Text>
                </View>
              </Pressable>
            )) : <Text style={styles.empty}>{t('property.buy.noSuggestions')}</Text>}
            {suggest.indiaPostDown ? <Text style={styles.empty}>{t('property.buy.indiaPostDown')}</Text> : null}
          </View>
        ) : null
      ) : null}

      {/* Chosen places */}
      {localities.length ? (
        <View style={styles.chips}>
          {localities.map((place) => (
            <View key={`${place.name}|${place.pincode}`} style={styles.chip}>
              <Text style={styles.chipText} numberOfLines={1}>{td(place.name)}{place.pincode && place.pincode !== place.name ? ` · ${place.pincode}` : ''}</Text>
              <Pressable
                onPress={() => onChange({ city, localities: localities.filter((chosen) => chosen !== place) })}
                hitSlop={8}
                accessibilityLabel={t('property.buy.removeLocality', { name: place.name })}
              >
                <X size={13} color={COLORS.brand[800]} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <CityPickerModal
        visible={cityOpen}
        value={city}
        cities={cities}
        onPick={(next) => {
          setCityOpen(false)
          // Places of another city no longer fit; a pick from "All cities" keeps them.
          onChange({ city: next, localities: next && next !== city && city ? [] : localities })
        }}
        onClose={() => setCityOpen(false)}
      />
    </View>
  )
}

const styles = createStyles((c) => ({
  bar: { flexDirection: 'row', gap: 8 },
  city: { maxWidth: '38%', height: 50, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 11 },
  cityText: { flexShrink: 1, fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text },
  box: { flex: 1, height: 50, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 12 },
  boxFocused: { borderColor: COLORS.brand[600], borderWidth: 1.5 },
  input: { flex: 1, height: '100%', fontSize: 14, fontFamily: 'Inter_400Regular', color: c.text },
  inputClear: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.slate[400] },
  problem: { marginTop: 6, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: '#dc2626' },
  suggestions: { marginTop: 8, overflow: 'hidden', borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  suggestionLine: { borderTopWidth: 1, borderColor: c.borderSoft },
  pressed: { backgroundColor: c.brandSoft },
  suggestionIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  suggestionTitle: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: c.text },
  suggestionSub: { marginTop: 1, fontSize: 12, fontFamily: 'Inter_400Regular', color: c.textMuted },
  empty: { padding: 14, fontSize: 13, fontFamily: 'Inter_400Regular', color: c.textMuted },
  chips: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: c.brandSoft, paddingLeft: 12, paddingRight: 10, paddingVertical: 6 },
  chipText: { flexShrink: 1, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: c.brandTextStrong },
}))
