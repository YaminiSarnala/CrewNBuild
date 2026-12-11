// "Update available" when the Play Store / App Store has a newer version of
// Crew&Build (expo-in-app-updates). Checked once when the app starts.
//
//   Android  Google Play's own in-app update: the full-screen flow when Play
//            allows it, otherwise a background download that is installed (the
//            app restarts) as soon as it has finished.
//   iOS      Apple has no in-app update, so this popup says a new version is on
//            the App Store; Update opens the App Store page over the app.
//
// Someone who says Later / cancels is asked again about the same store version
// only after a day. Skipped in development builds (no store version to compare).
import { useEffect, useState } from 'react'
import { Modal, Platform, Pressable, Text, View } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Download } from 'lucide-react-native'
import { useLanguage } from '../i18n/LanguageContext'
import { createStyles } from '../theme/createStyles'

// Loaded only when the check runs: an app built before this module was added
// (an older development build) has no native side for it, and a top-level
// import would crash it on launch. Without it, nothing is offered.
function inAppUpdates() {
  try {
    return require('expo-in-app-updates')
  } catch {
    return null
  }
}

const ASKED_KEY = 'crewnbuild_store_update_asked'
const ASK_AGAIN_AFTER_MS = 24 * 60 * 60 * 1000

// Whether this store version was offered less than a day ago.
async function recentlyAsked(storeVersion) {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(ASKED_KEY)) || 'null')
    return Boolean(saved && saved.version === String(storeVersion) && Date.now() - saved.at < ASK_AGAIN_AFTER_MS)
  } catch {
    return false
  }
}
async function rememberAsked(storeVersion) {
  try {
    await AsyncStorage.setItem(ASKED_KEY, JSON.stringify({ version: String(storeVersion), at: Date.now() }))
  } catch {
    // Storage unavailable: it is simply offered again next time.
  }
}

export default function StoreUpdatePrompt() {
  const { t } = useLanguage()
  const [iosVersion, setIosVersion] = useState(null) // the App Store version to offer

  useEffect(() => {
    if (__DEV__ || (Platform.OS !== 'android' && Platform.OS !== 'ios')) return undefined
    const ExpoInAppUpdates = inAppUpdates()
    if (!ExpoInAppUpdates) return undefined
    let active = true
    const subscriptions = []

    if (Platform.OS === 'android') {
      // A background (flexible) download has finished: install it now.
      subscriptions.push(ExpoInAppUpdates.addUpdateListener('updateDownloaded', () => {
        ExpoInAppUpdates.startUpdate().catch(() => {})
      }))
    }

    ;(async () => {
      try {
        const result = await ExpoInAppUpdates.checkForUpdate()
        if (!active || !result?.updateAvailable) return
        if (Platform.OS === 'android') {
          // An interrupted update resumes whatever was asked before.
          if (!result.updateInProgress && await recentlyAsked(result.storeVersion)) return
          await rememberAsked(result.storeVersion)
          await ExpoInAppUpdates.startUpdate(Boolean(result.immediateAllowed))
        } else {
          if (!result.storeVersion || await recentlyAsked(result.storeVersion)) return
          if (active) setIosVersion(String(result.storeVersion))
        }
      } catch {
        // No store connection, not installed from the store, etc.: nothing to offer.
      }
    })()

    return () => {
      active = false
      subscriptions.forEach((unsubscribe) => unsubscribe?.())
    }
  }, [])

  if (!iosVersion) return null

  const later = () => {
    rememberAsked(iosVersion)
    setIosVersion(null)
  }
  const update = () => {
    rememberAsked(iosVersion)
    setIosVersion(null)
    inAppUpdates()?.startUpdate().catch(() => {})
  }

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={later}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.icon}><Download size={24} color="#1a5038" /></View>
          <Text style={styles.title}>{t('mobile.update.title')}</Text>
          <Text style={styles.message}>{t('mobile.update.message', { version: iosVersion })}</Text>
          <View style={styles.buttons}>
            <Pressable onPress={later} accessibilityRole="button" style={[styles.button, styles.later]}>
              <Text style={styles.laterText}>{t('mobile.update.later')}</Text>
            </Pressable>
            <Pressable onPress={update} accessibilityRole="button" style={[styles.button, styles.update]}>
              <Text style={styles.updateText}>{t('mobile.update.update')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = createStyles((c) => ({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(15, 23, 42, 0.55)' },
  card: { width: '100%', maxWidth: 360, alignItems: 'center', borderRadius: 22, backgroundColor: c.card, paddingHorizontal: 22, paddingTop: 24, paddingBottom: 20 },
  icon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  title: { marginTop: 14, fontSize: 19, fontFamily: 'Manrope_800ExtraBold', color: c.text, textAlign: 'center' },
  message: { marginTop: 8, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_400Regular', color: c.textMuted, textAlign: 'center' },
  buttons: { marginTop: 22, width: '100%', flexDirection: 'row', gap: 10 },
  button: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  later: { borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  laterText: { fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text },
  update: { backgroundColor: '#1a5038' },
  updateText: { fontSize: 15, fontFamily: 'Inter_700Bold', color: '#ffffff' },
}))
