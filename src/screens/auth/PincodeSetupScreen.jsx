// The pincode step (web /pincode): an Indian account picks its pincode and post
// office before any dashboard. RootNavigator shows only this screen until the
// account has a pincode, so saving it is what opens the dashboard; there is no
// way past it other than signing out. The area is looked up as soon as all six
// digits are typed.
import { useEffect, useRef, useState } from 'react'
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native'
import { useDispatch, useSelector } from 'react-redux'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MapPin, Search, ArrowRight, CheckCircle2 } from 'lucide-react-native'
import { lookupPincodeArea, updateUserLocation } from '../../api/location'
import { mergeUser } from '../../store/authSlice'
import { useLogoutConfirm } from '../../components/LogoutConfirm'
import { useLanguage } from '../../i18n/LanguageContext'
import { PrimaryButton, GhostButton, GlassCard } from '../../components/ui'
import { toast } from '../../components/Toast'
import { createStyles } from '../../theme/createStyles'
import { useIndiaPincodeInput } from '../../utils/indiaPincode'

export default function PincodeSetupScreen({ navigation }) {
  const dispatch = useDispatch()
  const { askLogout, logoutModal } = useLogoutConfirm()
  const insets = useSafeAreaInsets()
  const user = useSelector((state) => state.auth.user)

  const [pincode, setPincode] = useState(String(user?.pincode || ''))
  const [areas, setAreas] = useState([])
  const [selectedArea, setSelectedArea] = useState('')
  const [lookupLoading, setLookupLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  // A problem with the typed pincode: shown under (and highlighting) the field.
  const [error, setError] = useState('')
  const pincodeProblem = (message) => {
    setError(message)
    toast.error(message)
  }
  const [areaDetails, setAreaDetails] = useState(null)
  const { t } = useLanguage()
  // India PIN field: a letter, symbol or 7th digit is refused whole (utils/indiaPincode).
  const pin = useIndiaPincodeInput()
  // The pincode the last lookup was for, so a slow answer for an older one is dropped.
  const lookedUp = useRef('')

  // Look the area up as soon as six digits are there (and on opening, for a
  // pincode the account already had).
  useEffect(() => {
    if (pincode.length !== 6) return undefined
    const timer = setTimeout(() => findAreas(pincode), 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pincode])

  async function findAreas(value = pincode.trim()) {

    if (!/^\d{6}$/.test(value)) {
      pincodeProblem('Enter a valid 6-digit pincode.')
      return
    }

    lookedUp.current = value
    setLookupLoading(true)
    setError('')
    setAreas([])
    setSelectedArea('')
    setAreaDetails(null)

    try {
const data = await lookupPincodeArea(value)
if (lookedUp.current !== value) return

const branches = Array.isArray(data?.post_offices)
  ? data.post_offices
  : []

setAreaDetails(data)
setAreas(branches)

if (branches.length === 1) {
  setSelectedArea(branches[0].name)
} else if (branches.length === 0) {
  pincodeProblem('No areas found for this pincode. Please try again.')
}
    } catch (err) {
      if (lookedUp.current !== value) return
      const detail = err?.response?.data?.detail
      pincodeProblem(
        (typeof detail === 'string' && detail) ||
          'Could not find this pincode. Please check your connection and try again.',
      )
    } finally {
      if (lookedUp.current === value) setLookupLoading(false)
    }
  }

  async function saveLocation() {
    if (!areaDetails || !selectedArea) {
      toast.error('Please look up your pincode and select an area.')
      return
    }

    setSaving(true)
    setError('')

    try {
      const updatedUser = await updateUserLocation(
        String(areaDetails.pincode || pincode).trim(),
        selectedArea,
      )

      // The saved pincode is what lets RootNavigator open the dashboard.
      dispatch(mergeUser({
        pincode: String(areaDetails.pincode || pincode).trim(),
        location: selectedArea,
        ...(updatedUser?.user || updatedUser || {}),
      }))
    } catch (err) {
      const detail = err?.response?.data?.detail
      toast.error(
        (typeof detail === 'string' && detail) ||
          (typeof detail?.message === 'string' && detail.message) ||
          'Could not save your location. Please try again.',
      )
      setSaving(false)
    }
  }
  return (
    <View style={styles.view}>
      <View
        style={[styles.view2, { paddingTop: insets.top + 18 }]}
      >
        <View style={styles.view3}>
          <MapPin size={25} color="#ffffff" />
        </View>

        <Text style={[styles.text, { fontSize: 27 }]}>
          Set your location
        </Text>

        <Text style={[styles.text2, { fontSize: 14, lineHeight: 21 }]}>
          Find construction services and professionals available in your area.
        </Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: 20,
            paddingBottom: insets.bottom + 28,
          }}
        >
          <GlassCard style={styles.glassCard}>
            <Text style={[styles.text3, { fontSize: 16 }]}>
              Enter your pincode
            </Text>

            <Text style={[styles.text4, { fontSize: 13, lineHeight: 19 }]}>
              We'll use this to find the correct service area.
            </Text>

            <TextInput
              value={pincode}
              onChangeText={(value) => pin.take(value, (next) => {
                setPincode(next)
                setAreas([])
                setSelectedArea('')
                setAreaDetails(null)
                setError('')
              })}
              placeholder="6-digit pincode"
              keyboardType="number-pad"
              accessibilityLabel="6-digit pincode"
              style={[styles.textInput, error || pin.refused ? styles.textInputInvalid : null, { fontSize: 16 }]}
            />
            {error || pin.refused ? (
              <Text accessibilityRole="alert" style={styles.fieldError}>
                {error || t('location.invalid')}
              </Text>
            ) : null}

            <View style={styles.view4}>
              <PrimaryButton
                label="Find my area"
                icon={<Search size={17} color="#ffffff" />}
                onPress={() => findAreas()}
                loading={lookupLoading}
                disabled={lookupLoading || pincode.length !== 6 || Boolean(areaDetails)}
                full
              />
            </View>

            {areaDetails ? (
              <View style={styles.view5}>
                <Text style={[styles.text5, { fontSize: 13 }]}>
                  {[
                    areaDetails.city,
                    areaDetails.district,
                    areaDetails.state,
                  ].filter(Boolean).join(', ')}
                </Text>
                <Text style={[styles.text6, { fontSize: 12 }]}>
                  Select your post office or area below.
                </Text>
              </View>
            ) : null}

            {areas.length > 0 ? (
              <View style={styles.view6}>
                <Text style={[styles.text7, { fontSize: 14 }]}>
                  Available areas
                </Text>
{areas.map((area) => {
  const selected = selectedArea === area.name

  return (
    <Pressable
      key={area.name}
      onPress={() => setSelectedArea(area.name)}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={[styles.pressable, selected ? styles.pressable2 : styles.pressable3]}
    >
      <Text
        style={[styles.text8, selected ? styles.text9 : styles.text10, { fontSize: 14 }]}
      >
        {area.name}
      </Text>

      {selected ? (
        <CheckCircle2 size={20} color="#2e7d55" />
      ) : null}
    </Pressable>
  )
})}

                <View style={styles.view7}>
                  <PrimaryButton
                    label="Save location"
                    icon={<ArrowRight size={17} color="#ffffff" />}
                    onPress={saveLocation}
                    loading={saving}
                    disabled={saving || !selectedArea}
                    full
                  />
                </View>
              </View>
            ) : null}

            {lookupLoading ? (
              <ActivityIndicator color="#2e7d55" style={{ marginTop: 18 }} />
            ) : null}
          </GlassCard>

          <Text style={[styles.text12, { fontSize: 12, lineHeight: 18 }]}>
            {t('mobile.pincode.required')}
          </Text>

          <View style={styles.view6}>
            <GhostButton
              label={t('mobile.pincode.signOut')}
              onPress={askLogout}
              full
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {logoutModal}
    </View>
  )
}

const styles = createStyles((c) => ({
  view: { flex: 1, backgroundColor: c.paper },
  view2: { backgroundColor: '#134127', paddingHorizontal: 17.5, paddingBottom: 24.5 },
  view3: { marginBottom: 17.5, height: 42, width: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  text: { fontFamily: 'Manrope_800ExtraBold', color: '#ffffff' },
  text2: { marginTop: 7, fontFamily: 'Inter_400Regular', color: '#c3dccd' },
  glassCard: { padding: 17.5 },
  text3: { fontFamily: 'Inter_700Bold', color: c.text },
  text4: { marginTop: 3.5, marginBottom: 14, fontFamily: 'Inter_400Regular', color: c.textMuted },
  textInput: { borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 14, paddingVertical: 14, fontFamily: 'Inter_400Regular', color: c.text },
  view4: { marginTop: 14 },
  view5: { marginTop: 17.5, borderRadius: 16, backgroundColor: c.brandSoft, padding: 14 },
  text5: { fontFamily: 'Inter_600SemiBold', color: c.brandTextStrong },
  text6: { marginTop: 3.5, fontFamily: 'Inter_400Regular', color: c.textMuted },
  view6: { marginTop: 17.5 },
  text7: { marginBottom: 10.5, fontFamily: 'Inter_700Bold', color: c.text },
  pressable: { marginBottom: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, borderWidth: 1, padding: 14 },
  pressable2: { borderColor: '#236645', backgroundColor: c.brandSoft },
  pressable3: { borderColor: c.border, backgroundColor: c.card },
  text8: { flex: 1, fontFamily: 'Inter_600SemiBold' },
  text9: { color: c.brandTextStrong },
  text10: { color: c.text },
  view7: { marginTop: 10.5 },
  textInputInvalid: { borderColor: '#dc2626' },
  fieldError: { marginTop: 6, fontSize: 11.5, lineHeight: 16, fontFamily: 'Inter_500Medium', color: '#dc2626' },
  text12: { marginTop: 14, textAlign: 'center', fontFamily: 'Inter_400Regular', color: c.textMuted },
}))
