// My Projects + Find Clients cards on every supplier dashboard (no More tab),
// and the "new nearby clients" count on Find Clients.
//
// Web SupplierDashboard keeps the nearby clients it has already shown per user
// and pincode (supplierHelpers readSeenSupplierClientKeys); any client not in
// that list is new, shown as a badge + dot on Find Clients until the page is
// opened. Here the list lives in AsyncStorage under the same key shape.
import { useCallback, useState } from 'react'
import { View, Text, Pressable } from 'react-native'
import { useSelector } from 'react-redux'
import { useFocusEffect } from '@react-navigation/native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Building2, ChevronRight, UserSearch } from 'lucide-react-native'
import { fetchSupplierClients } from '../../../api/profiles'
import { useLanguage } from '../../../i18n/LanguageContext'
import { userCountry } from '../../../utils/countryConfig'
import { COLORS } from '../../../theme/tokens'
import { createStyles } from '../../../theme/createStyles'

const storageKey = (userId, pincode) => `gharbano_seen_supplier_clients_${userId || 'guest'}_${pincode || 'all'}`

/** web supplierClientIdentity */
export function supplierClientIdentity(client) {
  return [client.type || 'CLIENT', client.user_id || 'user', client.project_id || client.id || 'profile'].join(':')
}

async function readSeen(userId, pincode) {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(storageKey(userId, pincode))) || '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

/** Find Clients calls this with the clients it shows: they are no longer new. */
export async function markSupplierClientsSeen(user, clients) {
  if (!user?.id || !Array.isArray(clients)) return
  const seen = await readSeen(user.id, user.pincode)
  const next = [...new Set([...seen, ...clients.map(supplierClientIdentity)])]
  if (next.length === seen.length) return
  try {
    await AsyncStorage.setItem(storageKey(user.id, user.pincode), JSON.stringify(next))
  } catch {
    // Storage unavailable: the badge just shows again next time.
  }
}

/** How many nearby clients this supplier has not seen yet; re-read on focus. */
export function useUnseenClientCount() {
  const user = useSelector((state) => state.auth.user)
  const [count, setCount] = useState(0)
  useFocusEffect(useCallback(() => {
    let active = true
    Promise.all([fetchSupplierClients(userCountry(user)).catch(() => []), readSeen(user?.id, user?.pincode)])
      .then(([clients, seen]) => {
        if (!active) return
        const list = Array.isArray(clients) ? clients : []
        const seenSet = new Set(seen)
        setCount(list.filter((client) => !seenSet.has(supplierClientIdentity(client))).length)
      })
    return () => { active = false }
  }, [user]))
  return count
}

export default function SupplierNavCards({ navigation }) {
  const { t } = useLanguage()
  const unseen = useUnseenClientCount()
  return (
    <View style={styles.navRow}>
      {[
        { route: 'SupplierMyProjects', label: t('ui.myProjects'), icon: Building2, badge: 0 },
        { route: 'SupplierFindClients', label: t('ui.findClients'), icon: UserSearch, badge: unseen },
      ].map(({ route, label, icon: Icon, badge }) => (
        <Pressable key={route} onPress={() => navigation.navigate(route)} style={styles.navCard} accessibilityRole="button">
          <View style={styles.navIcon}>
            <Icon size={18} color={COLORS.brand[800]} />
            {badge ? <View style={styles.dot} /> : null}
          </View>
          <Text style={styles.navText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
          {badge ? (
            <View style={styles.badge}><Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text></View>
          ) : (
            <ChevronRight size={16} color={COLORS.slate[400]} />
          )}
        </Pressable>
      ))}
    </View>
  )
}

const styles = createStyles((c) => ({
  navRow: { flexDirection: 'row', gap: 10 },
  navCard: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 12, paddingVertical: 13 },
  navIcon: { height: 34, width: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: c.brandSoft },
  navText: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text },
  dot: { position: 'absolute', top: -2, right: -2, height: 10, width: 10, borderRadius: 5, borderWidth: 2, borderColor: c.card, backgroundColor: '#e11d48' },
  badge: { minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#e11d48', paddingHorizontal: 5 },
  badgeText: { fontSize: 10.5, fontFamily: 'Inter_700Bold', color: '#ffffff' },
}))
