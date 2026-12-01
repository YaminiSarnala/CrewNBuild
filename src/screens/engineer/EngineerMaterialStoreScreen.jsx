// The Site Engineer's Store — port of the web features/shop/components/EngineerMaterialStore.jsx.
// The chosen project's materials, one card per product and variant:
//   In stock, Received, Used, the low-stock level and when it was last updated.
//   Record usage   quantity, date and an optional note (the server refuses more than
//                  is in stock, zero or less, and anyone but the assigned engineer).
//   Low-stock      set by the assigned Site Engineer or the builder; 0 turns it off.
//   History        every movement (received from an order / a daily record, used).
//   Reorder        opens the Product Catalog.
// Stock goes up when the supplier delivers an order line. Restructured server only.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { View, Text, Pressable, ScrollView, ActivityIndicator } from 'react-native'
import { BellRing, History, Minus, PackageOpen, RefreshCw } from 'lucide-react-native'
import { useAsyncData } from '../../components/DashboardShell'
import { ActionButton, LabeledInput, SearchBox, SelectChip, SheetModal, StackScreenShell } from '../../components/builder/BuilderUi'
import { useLanguage } from '../../i18n/LanguageContext'
import { apiErrorMessage } from '../../api/client'
import { fetchEngineerProjects } from '../../api/engineers'
import { fetchMaterialMovements, fetchMaterialStore, recordMaterialUsage, setMaterialThreshold } from '../../api/materialStore'
import { formatDate, formatDateTime, formatNumber } from '../../utils/formatters'
import { toast } from '../../components/Toast'
import { SmartImage } from './materialParts'
import { COLORS } from '../../theme/tokens'
import { ink, soft } from '../../theme/tint'
import { createStyles } from '../../theme/createStyles'

const FILTER_KEYS = { all: 'store.filter.all', in: 'store.filter.in', low: 'store.filter.low', out: 'store.filter.out' }
const SORT_KEYS = { name: 'store.sort.name', most: 'store.sort.most', least: 'store.sort.least', recent: 'store.sort.recent' }
const SOURCE_KEYS = { ORDER: 'store.source.order', DAILY_RECORD: 'store.source.dailyRecord', STORE_USAGE: 'store.source.store', OPENING: 'store.source.opening' }
const quantity = (value) => formatNumber(Math.round(Number(value || 0) * 1000) / 1000, '0')
const time = (value) => (value ? new Date(value).getTime() || 0 : 0)
const todayIso = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

// in / low / out, as the web stockState (low = at or below a level that is set).
function stockState(inStock, threshold) {
  const stock = Number(inStock || 0)
  if (stock <= 0) return 'out'
  if (Number(threshold) > 0 && stock <= Number(threshold)) return 'low'
  return 'in'
}

const STATE_TONES = {
  in: { bg: '#ecfdf5', fg: '#047857', key: 'store.filter.in' },
  low: { bg: '#fffbeb', fg: '#b45309', key: 'store.filter.low' },
  out: { bg: '#fff1f2', fg: '#be123c', key: 'store.filter.out' },
}

function StoreCard({ item, canRecord, canSetThreshold, onRecord, onThreshold, onHistory, onReorder }) {
  const { t, td } = useLanguage()
  const state = STATE_TONES[stockState(item.in_stock, item.minimum_stock)]
  const rows = [
    [t('store.received'), `${quantity(item.received_total)} ${item.unit}`],
    [t('store.used'), `${quantity(item.used_total)} ${item.unit}`],
    [t('store.threshold'), Number(item.minimum_stock) > 0 ? `${quantity(item.minimum_stock)} ${item.unit}` : t('store.thresholdOff')],
    [t('store.updated'), formatDateTime(item.updated_at) || '—'],
  ]
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <SmartImage src={item.image_url} style={styles.cardImage} iconSize={18} />
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle} numberOfLines={2}>{td(item.name)}</Text>
          {[item.brand, item.size].filter(Boolean).length ? <Text style={styles.meta} numberOfLines={1}>{[item.brand, item.size].filter(Boolean).join(' · ')}</Text> : null}
        </View>
        <View style={[styles.pill, { backgroundColor: soft(state.bg, state.fg) }]}>
          <Text style={[styles.pillText, { color: ink(state.fg) }]}>{t(state.key)}</Text>
        </View>
      </View>
      <View style={styles.stockLine}>
        <Text style={styles.stockNumber}>{quantity(item.in_stock)}</Text>
        <Text style={styles.stockUnit}>{item.unit}</Text>
        <Text style={styles.meta}>{t('store.inStock')}</Text>
      </View>
      {rows.map(([label, value]) => (
        <View key={label} style={styles.row}>
          <Text style={styles.rowLabel}>{label}</Text>
          <Text style={styles.rowValue}>{value}</Text>
        </View>
      ))}
      <View style={styles.actions}>
        {canRecord ? <ActionButton small icon={Minus} label={t('store.recordUsage')} disabled={Number(item.in_stock) <= 0} onPress={onRecord} /> : null}
        {canSetThreshold ? <ActionButton small tone="outline" icon={BellRing} label={t('store.setThreshold')} onPress={onThreshold} /> : null}
        <ActionButton small tone="outline" icon={History} label={t('store.history')} onPress={onHistory} />
        {item.listing_id ? <ActionButton small tone="outline" icon={RefreshCw} label={t('store.reorder')} onPress={onReorder} /> : null}
      </View>
    </View>
  )
}

function UsageSheet({ projectId, item, onClose, onSaved }) {
  const { t, td } = useLanguage()
  const [amount, setAmount] = useState('')
  const [usedOn, setUsedOn] = useState(todayIso())
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    const value = Number(amount)
    if (busy) return
    if (!(value > 0)) { setError(t('store.error.positive')); return }
    if (value > Number(item.in_stock)) { setError(t('store.error.tooMuch', { stock: quantity(item.in_stock), unit: item.unit })); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(usedOn)) { setError(t('store.usedOn')); return }
    setBusy(true)
    setError('')
    try {
      await recordMaterialUsage(projectId, item.id, { quantity: value, unit: item.unit, used_on: usedOn, note: note.trim() || null })
      onSaved(t('store.usageSaved', { name: td(item.name) }))
    } catch (failure) {
      setError(td(apiErrorMessage(failure, t('store.error.save'))))
      setBusy(false)
    }
  }
  return (
    <SheetModal visible title={t('store.recordUsage')} subtitle={td(item.name)} onClose={onClose}>
      <Text style={styles.meta}>{`${t('store.inStock')}: ${quantity(item.in_stock)} ${item.unit}`}</Text>
      <LabeledInput label={`${t('store.quantityUsed')} (${item.unit})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" error={error} />
      <LabeledInput label={t('store.usedOn')} value={usedOn} onChangeText={setUsedOn} placeholder="YYYY-MM-DD" />
      <LabeledInput label={t('store.note')} value={note} onChangeText={setNote} multiline maxLength={500} />
      <View style={styles.sheetButtons}>
        <ActionButton tone="outline" label={t('dash.common.cancel')} onPress={onClose} />
        <ActionButton label={busy ? t('store.saving') : t('store.saveUsage')} disabled={busy} onPress={submit} />
      </View>
    </SheetModal>
  )
}

function ThresholdSheet({ projectId, item, onClose, onSaved }) {
  const { t, td } = useLanguage()
  const [level, setLevel] = useState(Number(item.minimum_stock) > 0 ? String(item.minimum_stock) : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (busy) return
    const value = level.trim() === '' ? 0 : Number(level)
    if (!Number.isFinite(value) || value < 0) { setError(t('store.error.thresholdNegative')); return }
    setBusy(true)
    setError('')
    try {
      await setMaterialThreshold(projectId, item.id, { minimum_stock: value, unit: item.unit })
      onSaved(t('store.thresholdSaved', { name: td(item.name) }))
    } catch (failure) {
      setError(td(apiErrorMessage(failure, t('store.error.save'))))
      setBusy(false)
    }
  }
  return (
    <SheetModal visible title={t('store.setThreshold')} subtitle={td(item.name)} onClose={onClose}>
      <Text style={styles.meta}>{t('store.thresholdHint')}</Text>
      <LabeledInput label={`${t('store.threshold')} (${item.unit})`} value={level} onChangeText={setLevel} keyboardType="decimal-pad" error={error} />
      <View style={styles.sheetButtons}>
        <ActionButton tone="outline" label={t('dash.common.cancel')} onPress={onClose} />
        <ActionButton label={busy ? t('store.saving') : t('store.saveThreshold')} disabled={busy} onPress={submit} />
      </View>
    </SheetModal>
  )
}

function HistorySheet({ projectId, item, onClose }) {
  const { t, td } = useLanguage()
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    fetchMaterialMovements(projectId, item.id)
      .then((reply) => { if (active) setData(reply) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [projectId, item.id])
  const shown = data?.item || item
  const movements = data?.movements || []
  const sourceText = (source = {}) => {
    const label = t(SOURCE_KEYS[source.kind] || 'store.source.store')
    if (source.kind === 'ORDER') return `${label} #${source.number}`
    if (source.kind === 'DAILY_RECORD' && source.date) return `${label} · ${formatDate(source.date)}`
    return label
  }
  return (
    <SheetModal visible tall title={t('store.history')} subtitle={td(shown.name)} onClose={onClose}>
      <Text style={styles.meta}>
        {`${t('store.inStock')}: ${quantity(shown.in_stock)} ${shown.unit} · ${t('store.received')} ${quantity(shown.received_total)} · ${t('store.used')} ${quantity(shown.used_total)}`}
      </Text>
      <Text style={styles.sectionLabel}>{t('store.movements')}</Text>
      {failed ? <Text style={styles.error}>{t('store.error.load')}</Text>
        : !data ? <ActivityIndicator color={COLORS.brand[700]} style={{ margin: 12 }} />
        : !movements.length ? <Text style={styles.meta}>{t('store.noMovements')}</Text>
        : movements.map((movement) => {
          const used = movement.kind === 'USED'
          return (
            <View key={movement.id} style={styles.movement}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowValue}>{t(used ? 'store.kind.used' : movement.kind === 'OPENING' ? 'store.kind.opening' : 'store.kind.received')}</Text>
                <Text style={styles.meta}>{[sourceText(movement.source), movement.by && td(movement.by), movement.at && formatDate(movement.at)].filter(Boolean).join(' · ')}</Text>
                {movement.note ? <Text style={styles.meta}>{movement.note}</Text> : null}
              </View>
              <Text style={[styles.rowValue, { color: ink(used ? '#be123c' : '#047857') }]}>{`${used ? '−' : '+'}${quantity(movement.quantity)} ${movement.unit}`}</Text>
            </View>
          )
        })}
    </SheetModal>
  )
}

export default function EngineerMaterialStoreScreen({ navigation }) {
  const { t, td } = useLanguage()
  const projects = useAsyncData(fetchEngineerProjects, [])
  const projectList = Array.isArray(projects.data) ? projects.data : []
  const [pickedProject, setPickedProject] = useState(null)
  const projectId = projectList.some((project) => project.id === pickedProject) ? pickedProject : projectList[0]?.id || null
  const [store, setStore] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('name')
  const [search, setSearch] = useState('')
  const [usageFor, setUsageFor] = useState(null)
  const [thresholdFor, setThresholdFor] = useState(null)
  const [historyFor, setHistoryFor] = useState(null)

  const load = useCallback(async () => {
    if (!projectId) { setStore(null); return }
    setLoading(true)
    setError('')
    try {
      setStore(await fetchMaterialStore(projectId))
    } catch (failure) {
      setStore(null)
      setError(td(apiErrorMessage(failure, t('store.error.load'))))
    } finally {
      setLoading(false)
    }
  }, [projectId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])

  const items = useMemo(() => store?.items || [], [store])
  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const compare = {
      name: (a, b) => String(a.name).localeCompare(String(b.name)),
      most: (a, b) => b.in_stock - a.in_stock,
      least: (a, b) => a.in_stock - b.in_stock,
      recent: (a, b) => time(b.updated_at) - time(a.updated_at),
    }[sort]
    return items
      .filter((item) => filter === 'all' || stockState(item.in_stock, item.minimum_stock) === filter)
      .filter((item) => !needle || [item.name, item.brand, item.size, item.material].filter(Boolean).some((value) => String(value).toLowerCase().includes(needle)))
      .sort(compare)
  }, [items, filter, sort, search])

  const saved = (message) => {
    setUsageFor(null)
    setThresholdFor(null)
    toast.success(message)
    load()
  }

  return (
    <StackScreenShell
      title={t('shop.purchase.store')}
      onBack={() => navigation.goBack()}
      refreshing={loading}
      onRefresh={() => Promise.all([projects.reload(), load()])}
    >
      <View style={{ gap: 10 }}>
        {projectList.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {projectList.map((project) => {
              const on = project.id === projectId
              return (
                <Pressable key={project.id} onPress={() => setPickedProject(project.id)} style={[styles.chip, on ? styles.chipOn : null]}>
                  <Text style={[styles.chipText, on ? styles.chipTextOn : null]} numberOfLines={1}>{td(project.title)}</Text>
                </Pressable>
              )
            })}
          </ScrollView>
        ) : null}
        <SearchBox value={search} onChangeText={setSearch} placeholder={t('store.search')} />
        <View style={styles.filters}>
          <SelectChip placeholder={t('store.show')} value={filter === 'all' ? '' : filter} options={['in', 'low', 'out'].map((id) => ({ value: id, label: t(FILTER_KEYS[id]) }))} onChange={(value) => setFilter(value || 'all')} />
          <SelectChip placeholder={t('shop.eo.sortBy')} value={sort === 'name' ? '' : sort} options={['most', 'least', 'recent'].map((id) => ({ value: id, label: t(SORT_KEYS[id]) }))} onChange={(value) => setSort(value || 'name')} />
        </View>

        {projects.loading && !projectList.length ? <ActivityIndicator color={COLORS.brand[700]} style={{ margin: 20 }} />
          : !projectList.length ? <Empty title={t('store.empty')} hint={t('store.noProjects')} />
          : error ? <Text style={styles.error}>{error}</Text>
          : loading && !store ? <ActivityIndicator color={COLORS.brand[700]} style={{ margin: 20 }} />
          : !items.length ? <Empty title={t('store.empty')} hint={t('store.emptyHint')} />
          : !visible.length ? <Empty title={t('store.noMatch')} />
          : visible.map((item) => (
            <StoreCard
              key={item.id}
              item={item}
              canRecord={Boolean(store?.can_record_usage)}
              canSetThreshold={Boolean(store?.can_set_threshold)}
              onRecord={() => setUsageFor(item)}
              onThreshold={() => setThresholdFor(item)}
              onHistory={() => setHistoryFor(item)}
              onReorder={() => navigation.navigate('EngineerSuppliersTab', { tab: 'catalog' })}
            />
          ))}
      </View>
      {usageFor ? <UsageSheet projectId={projectId} item={usageFor} onClose={() => setUsageFor(null)} onSaved={saved} /> : null}
      {thresholdFor ? <ThresholdSheet projectId={projectId} item={thresholdFor} onClose={() => setThresholdFor(null)} onSaved={saved} /> : null}
      {historyFor ? <HistorySheet projectId={projectId} item={historyFor} onClose={() => setHistoryFor(null)} /> : null}
    </StackScreenShell>
  )
}

function Empty({ title, hint }) {
  return (
    <View style={styles.empty}>
      <PackageOpen size={30} color={COLORS.slate[400]} />
      <Text style={styles.emptyTitle}>{title}</Text>
      {hint ? <Text style={styles.meta}>{hint}</Text> : null}
    </View>
  )
}

const styles = createStyles((c) => ({
  card: { gap: 6, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardImage: { width: 44, height: 44, borderRadius: 10 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: c.text },
  meta: { fontSize: 12, fontWeight: '600', lineHeight: 17, color: c.textMuted },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { fontSize: 10.5, fontWeight: '800' },
  stockLine: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
  stockNumber: { fontFamily: 'Manrope_800ExtraBold', fontSize: 26, color: c.text },
  stockUnit: { fontSize: 13, fontWeight: '800', color: c.textSoft },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  rowLabel: { fontSize: 12, fontWeight: '600', color: c.textMuted },
  rowValue: { fontSize: 12.5, fontWeight: '800', color: c.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { maxWidth: 220, height: 34, justifyContent: 'center', borderRadius: 17, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 12 },
  chipOn: { backgroundColor: '#236645', borderColor: '#236645' },
  chipText: { fontSize: 12, fontWeight: '800', color: c.textMuted },
  chipTextOn: { color: '#ffffff' },
  sheetButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 },
  sectionLabel: { marginTop: 12, marginBottom: 4, fontSize: 12, fontWeight: '800', color: c.text },
  movement: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderTopWidth: 1, borderColor: c.borderSoft, paddingVertical: 9 },
  empty: { alignItems: 'center', gap: 6, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border, backgroundColor: c.card, paddingVertical: 32, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: c.text },
  error: { borderRadius: 12, backgroundColor: '#fff1f2', padding: 12, fontSize: 12.5, fontWeight: '800', color: '#be123c' },
}))