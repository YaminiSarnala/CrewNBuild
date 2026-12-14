// Contact Owner on a Buy card: a clean centred card with who the seller is and
// their number, then Close and Call. The phone comes from the same reveal as
// the property page (useOwnerPhone), so opening both asks the server once.
import { ActivityIndicator, Linking, Modal, Pressable, Text, View } from 'react-native'
import { useSelector } from 'react-redux'
import { Image } from 'expo-image'
import { Phone, PhoneOff, X } from 'lucide-react-native'
import useOwnerPhone, { callUrl, displayPhone } from './useOwnerPhone'
import { SELLER_ROLE_KEYS } from './propertyListingParts'
import { avatarFromPath } from '../../utils/avatars'
import { useLanguage } from '../../i18n/LanguageContext'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const GREEN = '#1a5038'

export default function OwnerContactSheet({ listing, onClose }) {
  const { t, td } = useLanguage()
  const account = useSelector((state) => state.auth.user)
  const owner = useOwnerPhone(listing, account, Boolean(listing))
  const role = listing ? t(SELLER_ROLE_KEYS[listing.seller_role] || 'role.owner') : ''
  const name = listing ? (td(owner?.name || listing.seller_name) || role) : ''
  const call = () => { if (owner?.phone) Linking.openURL(callUrl(owner.phone)).catch(() => {}) }

  return (
    <Modal visible={Boolean(listing)} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.fill} onPress={onClose} accessibilityLabel={t('dash.common.close')} />
        {listing ? (
          <View style={styles.card} accessibilityViewIsModal>
            <View style={styles.head}>
              <Text style={styles.title}>{t('property.contact.title')}</Text>
              <Pressable onPress={onClose} hitSlop={10} style={styles.close} accessibilityLabel={t('dash.common.close')}>
                <X size={14} color={COLORS.slate[600]} />
              </Pressable>
            </View>

            <View style={styles.person}>
              <Image source={avatarFromPath(listing.seller_profile_image_url, listing.seller_role)} style={styles.avatar} contentFit="cover" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={1}>{name}</Text>
                <Text style={styles.role} numberOfLines={1}>{role}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.phoneRow}>
              {owner?.phone ? (
                <>
                  <View style={styles.phoneIcon}><Phone size={13} color={COLORS.brand[700]} /></View>
                  <Text style={styles.phone}>{displayPhone(owner.phone)}</Text>
                </>
              ) : owner?.loading ? (
                <>
                  <ActivityIndicator size="small" color={COLORS.brand[700]} />
                  <Text style={styles.muted}>{t('property.owner.loading')}</Text>
                </>
              ) : (
                <>
                  <PhoneOff size={16} color={COLORS.slate[500]} />
                  <Text style={styles.muted}>{t(owner?.errorKey || 'property.owner.error.failed')}</Text>
                </>
              )}
            </View>

            <View style={styles.actions}>
              <Pressable onPress={onClose} accessibilityRole="button" style={({ pressed }) => [styles.button, styles.closeButton, pressed ? { opacity: 0.7 } : null]}>
                <Text style={styles.closeText}>{t('dash.common.close')}</Text>
              </Pressable>
              <Pressable
                onPress={call}
                disabled={!owner?.phone}
                accessibilityRole="button"
                accessibilityLabel={t('property.contact.call', { name })}
                style={({ pressed }) => [styles.button, styles.callButton, !owner?.phone ? styles.dim : null, pressed ? { opacity: 0.88 } : null]}
              >
                <Phone size={13} color="#ffffff" />
                <Text style={styles.callText}>{t('mobile.property.call')}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  )
}

const styles = createStyles((c) => ({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15, 23, 42, 0.45)', padding: 24 },
  card: { width: '100%', maxWidth: 320, borderRadius: 18, backgroundColor: c.card, padding: 16, elevation: 10, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 15, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  close: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: c.muted },
  person: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.muted },
  name: { fontSize: 14.5, fontFamily: 'Inter_700Bold', color: c.text },
  role: { marginTop: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: c.textMuted },
  divider: { marginTop: 14, height: 1, backgroundColor: c.borderSoft },
  phoneRow: { marginTop: 12, minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 8 },
  phoneIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  phone: { fontSize: 15, letterSpacing: 0.3, fontFamily: 'Inter_700Bold', color: c.text },
  muted: { flexShrink: 1, fontSize: 12.5, lineHeight: 18, fontFamily: 'Inter_500Medium', color: c.textMuted },
  actions: { marginTop: 16, flexDirection: 'row', gap: 10 },
  button: { flex: 1, height: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10 },
  closeButton: { borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  closeText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.textSecondary },
  callButton: { backgroundColor: GREEN },
  callText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#ffffff' },
  dim: { opacity: 0.5 },
}))
