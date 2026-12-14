// Buy → City ▾: the city list full screen (the web's list: the major cities +
// any with listings, the person's own city first), with a search box on top.
import { useEffect, useMemo, useState } from 'react'
import { FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowLeft, Check, MapPin, Search, X } from 'lucide-react-native'
import { useLanguage } from '../../i18n/LanguageContext'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

/** `value` the chosen city ('' = all); `onPick(city)`. */
export default function CityPickerModal({ visible, value, cities, onPick, onClose }) {
  const { t, td } = useLanguage()
  const insets = useSafeAreaInsets()
  const [query, setQuery] = useState('')
  useEffect(() => { if (visible) setQuery('') }, [visible])

  const shown = useMemo(() => {
    const term = query.trim().toLowerCase()
    return term ? cities.filter((name) => name.toLowerCase().includes(term)) : ['', ...cities]
  }, [cities, query])

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('dash.common.back')} style={styles.headerButton}>
            <ArrowLeft size={20} color={COLORS.slate[700]} />
          </Pressable>
          <Text style={styles.headerTitle}>{t('property.buy.city')}</Text>
        </View>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.slate[400]} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('property.buy.city')}
            placeholderTextColor={COLORS.slate[400]}
            autoCorrect={false}
            style={styles.searchInput}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} style={styles.inputClear} accessibilityLabel={t('property.buy.clearAll')}>
              <X size={13} color="#ffffff" />
            </Pressable>
          ) : null}
        </View>
        <FlatList
          data={shown}
          keyExtractor={(item) => item || 'all'}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
          renderItem={({ item }) => {
            const on = item === value
            return (
              <Pressable onPress={() => onPick(item)} style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}>
                <MapPin size={16} color={on ? COLORS.brand[700] : COLORS.slate[400]} />
                <Text style={[styles.rowText, on ? styles.rowTextOn : null]}>{item ? td(item) : t('property.buy.allCities')}</Text>
                {on ? <Check size={17} color={COLORS.brand[700]} /> : null}
              </Pressable>
            )
          }}
        />
      </View>
    </Modal>
  )
}

const styles = createStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.canvas },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.border, backgroundColor: c.card },
  headerButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  searchBox: { margin: 16, marginBottom: 8, height: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 14 },
  searchInput: { flex: 1, fontSize: 15, fontFamily: 'Inter_400Regular', color: c.text },
  inputClear: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.slate[400] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderColor: c.borderSoft },
  rowPressed: { backgroundColor: c.brandSoft },
  rowText: { flex: 1, fontSize: 15, fontFamily: 'Inter_500Medium', color: c.text },
  rowTextOn: { fontFamily: 'Inter_700Bold', color: c.brandTextStrong },
}))
