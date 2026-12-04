// The Site Engineer's Orders — port of the web EngineerPurchaseOrders
// (features/shop/components/MarketplacePurchaseViews.jsx). One row per purchase
// request placed from the cart; a row opens the order with every line and,
// for a delivered line not yet confirmed, "Mark as Received" (that line then
// enters the project's Store). Restructured server only.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { View, Text, Pressable, ActivityIndicator } from 'react-native'
import { ChevronRight, ShoppingBag } from 'lucide-react-native'
import { ActionButton, SearchBox, SheetModal, StackScreenShell } from '../../components/builder/BuilderUi'
import { useLanguage } from '../../i18n/LanguageContext'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import { apiErrorMessage } from '../../api/client'
import { fetchEngineerPurchase, fetchEngineerPurchases, receivePurchaseItem } from '../../api/purchases'
import { formatMoney } from '../../utils/countryConfig'
import { formatDate, formatNumber } from '../../utils/formatters'
import { COLORS } from '../../theme/tokens'
import { ink, soft } from '../../theme/tint'
import { createStyles } from '../../theme/createStyles'

const reference = (order) => `#${String(order.order_number || '').slice(0, 8).toUpperCase()}`
const statusTone = (value) => (['SUCCESSFUL', 'ACCEPTED', 'COMPLETED', 'FULFILLED'].includes(value) ? { bg: '#ecfdf5', fg: '#047857' }
  : ['FAILED', 'REJECTED'].includes(value) ? { bg: '#fff1f2', fg: '#be123c' } : { bg: '#f1f5f9', fg: '#334155' })

function StatusPill({ status }) {
  const { t } = useLanguage()
  const tone = statusTone(status)
  return (
    <View style={[styles.pill, { backgroundColor: soft(tone.bg, tone.fg) }]}>
      <Text style={[styles.pillText, { color: ink(tone.fg) }]}>{t(`shop.purchase.state.${status}`)}</Text>
    </View>
  )
}

function OrderSheet({ orderId, fallback, onClose, onReceived }) {
  const { t, td } = useLanguage()
  const [order, setOrder] = useState(fallback || null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reload = useCallback(() => fetchEngineerPurchase(orderId).then(setOrder).catch(() => {}), [orderId])
  useEffect(() => { reload() }, [reload])
  if (!order) return null
  const receive = async (lineId) => {
    setBusy(true)
    setError('')
    try {
      await receivePurchaseItem(order.id, lineId)
      await reload()
      onReceived()
    } catch (failure) {
      setError(td(apiErrorMessage(failure, t('shop.purchase.loadError'))))
    } finally {
      setBusy(false)
    }
  }
  return (
    <SheetModal visible tall title={`${t('shop.list.orderNumber')} ${reference(order).slice(1)}`} subtitle={td(order.supplier_name || '')} onClose={onClose}>
      <View style={styles.sheetTop}>
        <StatusPill status={order.status} />
        <Text style={styles.meta}>{[td(order.project_name || ''), formatDate(order.created_at)].filter(Boolean).join(' · ')}</Text>
      </View>
      {(order.items || []).map((item) => {
        const receivable = item.status === 'FULFILLED' && !item.received_at
        return (
          <View key={item.line_id || item.product_id} style={styles.line}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lineName}>{td(item.name)}</Text>
              <Text style={styles.meta}>{`${formatNumber(item.quantity)} ${td(item.unit || '')} · ${formatMoney(item.line_total)}`}</Text>
              <Text style={styles.meta}>
                {item.received_at ? `${t('shop.received')} · ${formatDate(item.received_at)}` : t(`shop.purchase.state.${item.status}`)}
              </Text>
            </View>
            {receivable ? <ActionButton small label={t('shop.markReceived')} disabled={busy} onPress={() => receive(item.line_id)} /> : null}
          </View>
        )
      })}
      <View style={styles.totalRow}>
        <Text style={styles.lineName}>{t('shop.estimatedAmount')}</Text>
        <Text style={styles.lineName}>{formatMoney(order.estimated_amount)}</Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </SheetModal>
  )
}

export default function EngineerPurchaseOrdersScreen({ navigation, route }) {
  const { t, td } = useLanguage()
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState(route?.params?.orderId || null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await fetchEngineerPurchases()
      setOrders(Array.isArray(list) ? list : [])
      setError('')
    } catch {
      setError(t('shop.purchase.loadError'))
    } finally {
      setLoading(false)
    }
  }, [t])
  useEffect(() => { load() }, [load])
  useLiveRefresh(load)

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return (orders || []).filter((order) => !needle
      || [order.order_number, order.supplier_name, order.project_name].filter(Boolean).some((value) => String(value).toLowerCase().includes(needle)))
  }, [orders, search])

  return (
    <StackScreenShell title={t('shop.orders')} onBack={() => navigation.goBack()} refreshing={loading} onRefresh={load}>
      <View style={{ gap: 10 }}>
        <SearchBox value={search} onChangeText={setSearch} placeholder={t('shop.eo.searchPlaceholder')} />
        {error ? <Text style={styles.error}>{error}</Text>
          : orders === null ? <ActivityIndicator color={COLORS.brand[700]} style={{ margin: 20 }} />
          : !visible.length ? (
            <View style={styles.empty}>
              <ShoppingBag size={30} color={COLORS.slate[400]} />
              <Text style={styles.lineName}>{t('shop.noOrders')}</Text>
              <Text style={styles.meta}>{t('shop.noOrdersHint')}</Text>
            </View>
          ) : visible.map((order) => (
            <Pressable key={order.id} onPress={() => setOpenId(order.id)} style={styles.card}>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.cardTop}>
                  <Text style={styles.lineName}>{reference(order)}</Text>
                  <StatusPill status={order.status} />
                </View>
                <Text style={styles.meta} numberOfLines={1}>{`${t('shop.eo.supplier')}: ${td(order.supplier_name || '')}`}</Text>
                <Text style={styles.meta} numberOfLines={1}>{[td(order.project_name || ''), formatDate(order.created_at)].filter(Boolean).join(' · ')}</Text>
                <Text style={styles.meta} numberOfLines={1}>{(order.items || []).map((item) => `${td(item.name)} × ${formatNumber(item.quantity)} ${td(item.unit || '')}`).join(', ')}</Text>
                <Text style={styles.amount}>{formatMoney(order.estimated_amount)}</Text>
              </View>
              <ChevronRight size={16} color={COLORS.slate[400]} />
            </Pressable>
          ))}
      </View>
      {openId ? (
        <OrderSheet orderId={openId} fallback={(orders || []).find((order) => order.id === openId)} onClose={() => setOpenId(null)} onReceived={load} />
      ) : null}
    </StackScreenShell>
  )
}

const styles = createStyles((c) => ({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { fontSize: 12, fontWeight: '600', lineHeight: 17, color: c.textMuted },
  amount: { marginTop: 2, fontSize: 14, fontWeight: '800', color: c.text },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { fontSize: 10.5, fontWeight: '800' },
  sheetTop: { gap: 6, marginBottom: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: c.borderSoft, paddingVertical: 10 },
  lineName: { fontSize: 13.5, fontWeight: '800', color: c.text },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.border, paddingTop: 10, marginTop: 4 },
  empty: { alignItems: 'center', gap: 6, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border, backgroundColor: c.card, paddingVertical: 32, paddingHorizontal: 20 },
  error: { borderRadius: 12, backgroundColor: '#fff1f2', padding: 12, fontSize: 12.5, fontWeight: '800', color: '#be123c' },
}))