// The "Log out?" confirmation, as the app's own popup (not the system Alert).
// Every log-out button asks through it:
//
//   const { askLogout, logoutModal } = useLogoutConfirm()
//   <Pressable onPress={askLogout} />
//   {logoutModal}
import { useState } from 'react'
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native'
import { useDispatch } from 'react-redux'
import { LogOut } from 'lucide-react-native'
import { logoutUser } from '../store/authSlice'
import { useLanguage } from '../i18n/LanguageContext'
import { createStyles } from '../theme/createStyles'

export function useLogoutConfirm() {
  const [open, setOpen] = useState(false)
  return {
    askLogout: () => setOpen(true),
    logoutModal: <LogoutConfirmModal visible={open} onClose={() => setOpen(false)} />,
  }
}

export function LogoutConfirmModal({ visible, onClose }) {
  const dispatch = useDispatch()
  const { t } = useLanguage()
  const [leaving, setLeaving] = useState(false)

  const confirm = async () => {
    setLeaving(true)
    try {
      await dispatch(logoutUser())
    } finally {
      // Signed out: this screen is about to go; close the popup either way.
      setLeaving(false)
      onClose()
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={leaving ? () => {} : onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={leaving ? undefined : onClose} accessibilityLabel={t('dash.common.cancel')} />
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.icon}>
            <LogOut size={24} color="#e11d48" />
          </View>
          <Text style={styles.title}>{t('mobile.logout.title')}</Text>
          <Text style={styles.message}>{t('mobile.logout.message')}</Text>
          <View style={styles.buttons}>
            <Pressable onPress={onClose} disabled={leaving} accessibilityRole="button" style={[styles.button, styles.cancel, leaving ? styles.dim : null]}>
              <Text style={styles.cancelText}>{t('dash.common.cancel')}</Text>
            </Pressable>
            <Pressable onPress={confirm} disabled={leaving} accessibilityRole="button" style={[styles.button, styles.leave]}>
              {leaving ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.leaveText}>{t('mobile.logout.confirm')}</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = createStyles((c) => ({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(15, 23, 42, 0.55)' },
  backdropTap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  card: { width: '100%', maxWidth: 360, alignItems: 'center', borderRadius: 22, backgroundColor: c.card, paddingHorizontal: 22, paddingTop: 24, paddingBottom: 20 },
  icon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.roseSoft || '#ffe4e6' },
  title: { marginTop: 14, fontSize: 19, fontFamily: 'Manrope_800ExtraBold', color: c.text, textAlign: 'center' },
  message: { marginTop: 8, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_400Regular', color: c.textMuted, textAlign: 'center' },
  buttons: { marginTop: 22, width: '100%', flexDirection: 'row', gap: 10 },
  button: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cancel: { borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  cancelText: { fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text },
  leave: { backgroundColor: '#e11d48' },
  leaveText: { fontSize: 15, fontFamily: 'Inter_700Bold', color: '#ffffff' },
  dim: { opacity: 0.5 },
}))
