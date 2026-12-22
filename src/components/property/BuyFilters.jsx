// Buy → filters, the phone's own way: the full Filters page (every filter, Reset,
// and "Show N properties" with the live count) and small bottom sheets for the
// quick chips (Sort, BHK, Budget, Type). Values and rules: ./buySearch.
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check, X } from 'lucide-react-native'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  AMENITIES, AREA_STOPS, BATHROOMS, BHK_OPTIONS, FACING, FACING_KEYS, FLOORS, FURNISHING, POSSESSION, PRICE_STOPS,
  PROPERTY_TYPES, SELLERS, SORTS, bhkLabel, cleanFilters, compactRupees, countFilters, emptyFilters, floorLabel, sqft,
  visibleFilters,
} from './buySearch'
import { DEPOSIT_STOPS, PREFERRED_TENANTS, RENT_STOPS } from './rentalTerms'
import { DateField } from '../form'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

// ---------------------------------------------------------------- building blocks

/** A neat bottom sheet: as tall as its content (at most ~75%), rounded top, soft backdrop. */
export function BottomSheet({ visible, title, onClose, children, footer }) {
  const insets = useSafeAreaInsets()
  const { t } = useLanguage()
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.sheetBackdrop}>
        <Pressable style={styles.fill} onPress={onClose} accessibilityLabel={t('dash.common.close')} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
          <View style={styles.handle} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle} numberOfLines={1}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={t('dash.common.close')} style={styles.sheetClose}>
              <X size={18} color={COLORS.slate[500]} />
            </Pressable>
          </View>
          <ScrollView style={styles.sheetBody} contentContainerStyle={{ paddingBottom: 6 }} bounces={false}>
            {children}
          </ScrollView>
          {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  )
}

function Chip({ label, on, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on ? styles.chipOn : null]}>
      {on ? <Check size={13} color="#ffffff" strokeWidth={3} /> : null}
      <Text style={[styles.chipText, on ? styles.chipTextOn : null]} numberOfLines={1}>{label}</Text>
    </Pressable>
  )
}

/** One choice ('' = Any) or several (`multi`) as wrapping chips. */
function Choices({ options, value, onChange, multi = false, any }) {
  const { t } = useLanguage()
  return (
    <View style={styles.chips}>
      {!multi && any !== false ? <Chip label={any || t('property.buy.any')} on={!value} onPress={() => onChange('')} /> : null}
      {options.map(({ id, label }) => {
        const on = multi ? value.includes(id) : value === id
        return (
          <Chip
            key={id}
            label={label}
            on={on}
            onPress={() => onChange(multi ? (on ? value.filter((x) => x !== id) : [...value, id]) : (on ? '' : id))}
          />
        )
      })}
    </View>
  )
}

/** Minimum / Maximum as two rows of steps; null = no limit. */
function MinMax({ stops, min, max, format, onChange, minLabel, maxLabel }) {
  const { t } = useLanguage()
  const reversed = min != null && max != null && min > max
  const row = (label, current, noneLabel, set) => (
    <>
      <Text style={styles.subLabel}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stepRow}>
        <Chip label={noneLabel} on={current == null} onPress={() => set(null)} />
        {stops.map((stop) => <Chip key={stop} label={format(stop)} on={current === stop} onPress={() => set(current === stop ? null : stop)} />)}
      </ScrollView>
    </>
  )
  return (
    <>
      {row(minLabel || t('property.buy.minPrice'), min, t('property.buy.noMin'), (value) => onChange(value, max))}
      {row(maxLabel || t('property.buy.maxPrice'), max, t('property.buy.noMax'), (value) => onChange(min, value))}
      {reversed ? <Text style={styles.warn}>{t('property.buy.priceReversed')}</Text> : null}
    </>
  )
}

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  )
}

// ---------------------------------------------------------------- sections

export function TypeChoices({ filters, setFilters, typeLabel }) {
  const { t } = useLanguage()
  return (
    <Choices
      options={PROPERTY_TYPES.map((id) => ({ id, label: typeLabel(id) }))}
      value={filters.propertyType}
      any={t('property.filter.allTypes')}
      onChange={(propertyType) => setFilters(cleanFilters({ ...filters, propertyType }))}
    />
  )
}
export function BhkChoices({ filters, setFilters }) {
  const { t } = useLanguage()
  return <Choices multi options={BHK_OPTIONS.map((id) => ({ id, label: bhkLabel(t, id) }))} value={filters.bhk} onChange={(bhk) => setFilters({ ...filters, bhk })} />
}
/** The price range; on the Rent search, the monthly rent. */
export function BudgetChoices({ filters, setFilters, rental = false }) {
  return (
    <MinMax
      stops={rental ? RENT_STOPS : PRICE_STOPS}
      min={filters.minPrice}
      max={filters.maxPrice}
      format={compactRupees}
      onChange={(minPrice, maxPrice) => setFilters({ ...filters, minPrice, maxPrice })}
    />
  )
}

/** The Rent search's own filters: deposit, available by, preferred tenants, no brokerage. */
function RentSections({ filters, set }) {
  const { t } = useLanguage()
  return (
    <>
      <Section title={t('property.field.security_deposit_amount')}>
        <MinMax
          stops={DEPOSIT_STOPS}
          min={filters.minDeposit}
          max={filters.maxDeposit}
          format={compactRupees}
          minLabel={t('property.rent.minDepositLabel')}
          maxLabel={t('property.rent.maxDepositLabel')}
          onChange={(minDeposit, maxDeposit) => set({ minDeposit, maxDeposit })}
        />
      </Section>
      <Section title={t('property.rent.availableByTitle')}>
        <DateField label="" value={filters.availableBy} onChange={(availableBy) => set({ availableBy: availableBy || '' })} placeholder={t('property.rent.availableByTitle')} containerStyle={{ marginBottom: 0 }} />
      </Section>
      <Section title={t('property.field.preferred_tenants')}>
        <Choices
          multi
          options={PREFERRED_TENANTS.filter((code) => code !== 'ANY').map((id) => ({ id, label: t(`property.tenant.${id}`) }))}
          value={filters.tenants || []}
          onChange={(tenants) => set({ tenants: PREFERRED_TENANTS.filter((code) => tenants.includes(code)) })}
        />
      </Section>
      <Section title={t('property.field.brokerage')}>
        <View style={styles.chips}><Chip label={t('property.brokerage.NONE')} on={Boolean(filters.noBrokerage)} onPress={() => set({ noBrokerage: !filters.noBrokerage })} /></View>
      </Section>
    </>
  )
}

/** Every filter section, the ones the chosen type has. */
function FilterSections({ filters, setFilters, typeLabel, rental }) {
  const { t } = useLanguage()
  const show = visibleFilters(filters.propertyType, rental)
  const set = (patch) => setFilters({ ...filters, ...patch })
  return (
    <>
      <Section title={t('property.type')}><TypeChoices filters={filters} setFilters={setFilters} typeLabel={typeLabel} /></Section>
      {show.bhk ? <Section title={t('property.buy.bhk')}><BhkChoices filters={filters} setFilters={setFilters} /></Section> : null}
      <Section title={t(rental ? 'property.rent.rentRange' : 'property.buy.priceRange')}><BudgetChoices filters={filters} setFilters={setFilters} rental={rental} /></Section>
      {rental ? <RentSections filters={filters} set={set} /> : null}
      {show.area ? (
        <Section title={t('property.buy.areaRange')}>
          <MinMax stops={AREA_STOPS} min={filters.minArea} max={filters.maxArea} format={sqft} onChange={(minArea, maxArea) => set({ minArea, maxArea })} />
        </Section>
      ) : null}
      {show.possession ? (
        <Section title={t('property.buy.possession')}>
          <Choices options={POSSESSION.map((id) => ({ id, label: t(`property.possession.${id}`) }))} value={filters.possession} onChange={(possession) => set({ possession })} />
        </Section>
      ) : null}
      {show.bathrooms ? (
        <Section title={t('property.bathrooms')}>
          <Choices options={BATHROOMS.map((id) => ({ id, label: `${id}+` }))} value={filters.bathrooms} onChange={(bathrooms) => set({ bathrooms })} />
        </Section>
      ) : null}
      {show.parking ? (
        <Section title={t('property.field.parking')}>
          <View style={styles.chips}><Chip label={t('property.buy.withParking')} on={filters.parking} onPress={() => set({ parking: !filters.parking })} /></View>
        </Section>
      ) : null}
      {show.furnishing ? (
        <Section title={t('property.furnishing')}>
          <Choices options={FURNISHING.map((id) => ({ id, label: t(`property.furnishing.${id}`) }))} value={filters.furnishing} onChange={(furnishing) => set({ furnishing })} />
        </Section>
      ) : null}
      <Section title={t('property.facing')}>
        <Choices options={FACING.map((id) => ({ id, label: t(FACING_KEYS[id]) }))} value={filters.facing} onChange={(facing) => set({ facing })} />
      </Section>
      {show.floors ? (
        <Section title={t('property.buy.flatFloor')}>
          <Choices multi options={FLOORS.map((id) => ({ id, label: floorLabel(t, id) }))} value={filters.floors} onChange={(floors) => set({ floors })} />
        </Section>
      ) : null}
      {show.amenities ? (
        <Section title={t('property.field.amenities')}>
          <Choices multi options={AMENITIES.map((id) => ({ id, label: t(`property.amenity.${id}`) }))} value={filters.amenities} onChange={(amenities) => set({ amenities })} />
        </Section>
      ) : null}
      <Section title={t('property.buy.postedBy')}>
        <Choices options={SELLERS.map((id) => ({ id, label: t(`property.buy.seller.${id}`) }))} value={filters.seller} onChange={(seller) => set({ seller })} />
      </Section>
    </>
  )
}

// ---------------------------------------------------------------- the Filters page

/**
 * Full screen. Changes stay a draft until "Show N properties"; `countFor(filters)`
 * resolves the number of results for a draft (shown on that button).
 */
export function FiltersModal({ visible, filters, onApply, onClose, countFor, typeLabel, rental = false }) {
  const { t } = useLanguage()
  const insets = useSafeAreaInsets()
  const [draft, setDraft] = useState(filters)
  const [count, setCount] = useState(null)
  const request = useRef(0)

  useEffect(() => { if (visible) setDraft(filters) }, [visible]) // eslint-disable-line react-hooks/exhaustive-deps

  // The live count for the draft, once changes pause.
  useEffect(() => {
    if (!visible) return undefined
    const id = ++request.current
    setCount(null)
    const timer = setTimeout(async () => {
      try {
        const total = await countFor(draft)
        if (id === request.current) setCount(total)
      } catch {
        if (id === request.current) setCount(null)
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [draft, visible]) // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = countFilters(cleanFilters(draft, rental))
  const reversed = (draft.minPrice != null && draft.maxPrice != null && draft.minPrice > draft.maxPrice)
    || (draft.minArea != null && draft.maxArea != null && draft.minArea > draft.maxArea)
    || (draft.minDeposit != null && draft.maxDeposit != null && draft.minDeposit > draft.maxDeposit)
  const showLabel = count == null ? t('property.buy.searching') : count === 1 ? t('property.buy.showOne') : t('property.buy.showCount', { count })

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.page, { paddingTop: insets.top }]}>
        <View style={styles.pageHead}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={t('dash.common.close')} style={styles.headButton}>
            <X size={20} color={COLORS.slate[700]} />
          </Pressable>
          <Text style={styles.pageTitle}>{t('property.buy.filters')}{chosen ? ` (${chosen})` : ''}</Text>
          <Pressable onPress={() => setDraft(emptyFilters())} disabled={!chosen} hitSlop={10} style={!chosen ? styles.dim : null}>
            <Text style={styles.reset}>{t('property.buy.reset')}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.pageBody}>
          <FilterSections filters={draft} setFilters={setDraft} typeLabel={typeLabel} rental={rental} />
        </ScrollView>
        <View style={[styles.pageFooter, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pressable
            onPress={() => onApply(cleanFilters(draft, rental))}
            disabled={reversed}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, reversed ? styles.dim : null, pressed ? { opacity: 0.85 } : null]}
          >
            {count == null ? <ActivityIndicator color="#ffffff" size="small" /> : null}
            <Text style={styles.primaryText}>{showLabel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

// ---------------------------------------------------------------- quick sheets

/** Sort: tap one and it applies. */
export function SortSheet({ visible, sort, onChange, onClose }) {
  const { t } = useLanguage()
  return (
    <BottomSheet visible={visible} title={t('property.buy.sortBy')} onClose={onClose}>
      {SORTS.map(({ id, labelKey }) => (
        <Pressable key={id} onPress={() => { onChange(id); onClose() }} style={({ pressed }) => [styles.option, pressed ? styles.optionPressed : null]}>
          <Text style={[styles.optionText, sort === id ? styles.optionTextOn : null]}>{t(labelKey)}</Text>
          {sort === id ? <Check size={18} color={COLORS.brand[700]} /> : null}
        </Pressable>
      ))}
    </BottomSheet>
  )
}

/** BHK / Budget / Type in a small sheet, with Apply. `kind`: 'bhk' | 'budget' | 'type'. */
export function QuickFilterSheet({ kind, filters, onApply, onClose, typeLabel, rental = false }) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState(filters)
  useEffect(() => { if (kind) setDraft(filters) }, [kind]) // eslint-disable-line react-hooks/exhaustive-deps
  const titles = { bhk: t('property.buy.bhk'), budget: t(rental ? 'property.rent.rentRange' : 'property.buy.priceRange'), type: t('property.type') }
  const reversed = draft.minPrice != null && draft.maxPrice != null && draft.minPrice > draft.maxPrice
  return (
    <BottomSheet
      visible={Boolean(kind)}
      title={titles[kind] || ''}
      onClose={onClose}
      footer={(
        <Pressable onPress={() => onApply(cleanFilters(draft, rental))} disabled={reversed} accessibilityRole="button" style={[styles.primary, reversed ? styles.dim : null]}>
          <Text style={styles.primaryText}>{t('shop.eo.applyFilters')}</Text>
        </Pressable>
      )}
    >
      {kind === 'bhk' ? <BhkChoices filters={draft} setFilters={setDraft} /> : null}
      {kind === 'budget' ? <BudgetChoices filters={draft} setFilters={setDraft} rental={rental} /> : null}
      {kind === 'type' ? <TypeChoices filters={draft} setFilters={setDraft} typeLabel={typeLabel} /> : null}
    </BottomSheet>
  )
}

const styles = createStyles((c) => ({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  dim: { opacity: 0.45 },

  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: c.card, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  sheetTitle: { flex: 1, fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  sheetClose: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.borderSoft || c.muted },
  sheetBody: { paddingHorizontal: 20 },
  sheetFooter: { paddingHorizontal: 20, paddingTop: 12 },

  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 15, borderBottomWidth: 1, borderColor: c.borderSoft },
  optionPressed: { opacity: 0.6 },
  optionText: { fontSize: 15, fontFamily: 'Inter_500Medium', color: c.text },
  optionTextOn: { fontFamily: 'Inter_700Bold', color: c.brandTextStrong },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stepRow: { gap: 8, paddingBottom: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { borderColor: '#1a5038', backgroundColor: '#1a5038' },
  chipText: { fontSize: 13.5, fontFamily: 'Inter_600SemiBold', color: c.text },
  chipTextOn: { color: '#ffffff' },
  subLabel: { marginTop: 4, marginBottom: 8, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: c.textMuted },
  warn: { marginTop: 8, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: '#dc2626' },

  page: { flex: 1, backgroundColor: c.canvas },
  pageHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.border, backgroundColor: c.card },
  headButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  pageTitle: { flex: 1, fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  reset: { fontSize: 14.5, fontFamily: 'Inter_700Bold', color: c.brandText },
  pageBody: { padding: 16, gap: 12 },
  section: { borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 16 },
  sectionTitle: { marginBottom: 12, fontSize: 15, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  pageFooter: { borderTopWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 16, paddingTop: 12 },
  primary: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, backgroundColor: '#1a5038' },
  primaryText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#ffffff' },
}))
