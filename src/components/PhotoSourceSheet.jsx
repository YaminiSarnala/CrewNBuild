// "Take photo" or "Choose from gallery", asked before a photo upload. The
// caller opens the camera or the gallery for the choice (pickPhotos below).
import { Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as ImagePicker from 'expo-image-picker'
import { Camera, ChevronRight, Images } from 'lucide-react-native'
import { toast } from './Toast'
import { useLanguage } from '../i18n/LanguageContext'
import { COLORS } from '../theme/tokens'
import { createStyles } from '../theme/createStyles'

/**
 * Photos from the camera ('camera': one photo) or the gallery ('gallery': one,
 * or several when `multiple`). Asks for the permission it needs; [] when the
 * person cancels or refuses.
 */
export async function pickPhotos(source, { multiple = false, t }) {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) {
      toast.error(t('mobile.propertyForm.cameraDeniedBody'), { title: t('photo.cameraDenied') })
      return []
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
    return result.canceled ? [] : (result.assets || [])
  }
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!permission.granted) {
    toast.error(t('mobile.account.permissionPropertyPhotos'), { title: t('mobile.account.permissionTitle') })
    return []
  }
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: multiple })
  return result.canceled ? [] : (result.assets || [])
}

function Option({ Icon, title, hint, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.option, pressed ? styles.optionPressed : null]}>
      <View style={styles.optionIcon}><Icon size={22} color={COLORS.brand[700]} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionHint}>{hint}</Text>
      </View>
      <ChevronRight size={18} color={COLORS.slate[400]} />
    </Pressable>
  )
}

/** `onPick('camera' | 'gallery')` after the sheet closes; `onClose` on cancel. */
export default function PhotoSourceSheet({ visible, title, onPick, onClose }) {
  const { t } = useLanguage()
  const insets = useSafeAreaInsets()
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={onClose} accessibilityLabel={t('dash.common.cancel')} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <Option Icon={Camera} title={t('photo.camera')} hint={t('photo.cameraHint')} onPress={() => onPick('camera')} />
          <Option Icon={Images} title={t('photo.gallery')} hint={t('photo.galleryHint')} onPress={() => onPick('gallery')} />
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.cancel}>
            <Text style={styles.cancelText}>{t('dash.common.cancel')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const styles = createStyles((c) => ({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.5)' },
  backdropTap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: c.card, paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: 6 },
  title: { marginBottom: 4, fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 14 },
  optionPressed: { backgroundColor: c.brandSoft },
  optionIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  optionTitle: { fontSize: 15, fontFamily: 'Inter_700Bold', color: c.text },
  optionHint: { marginTop: 2, fontSize: 12.5, fontFamily: 'Inter_400Regular', color: c.textMuted },
  cancel: { marginTop: 2, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  cancelText: { fontSize: 15, fontFamily: 'Inter_700Bold', color: c.textMuted },
}))
