// "Add to cart" for an engineer's material (web BuyerProductCard / ProductCatalogPage
// addToCart). The cart belongs to a project; the server adds the line only for a
// supplier this project's builder accepted, and answers with the whole cart.
import { useState } from 'react'
import { View, Text } from 'react-native'
import { useDispatch } from 'react-redux'
import { ShoppingCart } from 'lucide-react-native'
import { useLanguage } from '../../i18n/LanguageContext'
import { addProductToCart } from '../../store/cartSlice'
import { quantityProblem } from '../../utils/quantityUnits'
import QuantityField from '../../components/QuantityField'
import { ActionButton } from '../../components/builder/BuilderUi'
import { toast } from '../../components/Toast'
import { createStyles } from '../../theme/createStyles'

export default function EngineerAddToCart({ projectId, productId, name, unit, available, compact = false }) {
  const { t, td } = useLanguage()
  const dispatch = useDispatch()
  const [quantity, setQuantity] = useState('1')
  const [busy, setBusy] = useState(false)
  const outOfStock = Number(available) <= 0
  const problem = quantity.trim() ? quantityProblem(quantity, unit) : t('store.error.positive')

  if (!projectId) {
    return <Text style={styles.note}>{t('dash.engineer.suppliers.selectProject')}</Text>
  }

  const add = async () => {
    if (busy || outOfStock || problem) return
    setBusy(true)
    const result = await dispatch(addProductToCart({ projectId, productId, quantity: Number(quantity) }))
    setBusy(false)
    if (result.meta.requestStatus === 'fulfilled') {
      toast.success(`${td(name || '')} — ${t('shop.addedToCart')}`)
      setQuantity('1')
    } else {
      toast.error(td(result.payload || t('shop.addToCart')))
    }
  }

  return (
    <View style={[styles.row, compact ? styles.rowCompact : null]}>
      {!compact ? (
        <View style={{ flex: 1 }}>
          <QuantityField value={quantity} unit={unit} onChange={setQuantity} disabled={busy || outOfStock} label={`${t('shop.quantity')} ${td(name || '')}`} />
        </View>
      ) : null}
      <ActionButton
        small={compact}
        icon={ShoppingCart}
        label={t('shop.addToCart')}
        disabled={busy || outOfStock || Boolean(problem)}
        onPress={add}
      />
    </View>
  )
}

const styles = createStyles((c) => ({
  row: { marginTop: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  rowCompact: { marginTop: 6 },
  note: { marginTop: 10, fontSize: 12, fontWeight: '700', color: c.textMuted },
}))