// Port of web pages/contractor/ContractorProfileSettings.jsx (+ the dashboard's
// saveContractorSettingsChanges and DeleteAccountSection).
//
// Reads GET /contractors/{id}/profile and saves through PATCH
// /auth/complete-profile with the FULL builder payload, exactly as the web
// builds it, so a save never blanks a field this screen does not show. The
// profile photo uses PATCH /auth/profile-image and the company logo PATCH
// /auth/business-logo, both after POST /files/upload. Account deletion is
// DELETE /account.
// Strings use the web cps.* / ps.* / account.* keys; mobile-only ones are mobile.account.*.
import { useCallback, useEffect, useState } from 'react'
import { View, Text, Pressable, Switch } from 'react-native'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useDispatch, useSelector } from 'react-redux'
import { Camera, Plus, Trash2, Building2, ImagePlus } from 'lucide-react-native'
import { Panel, PanelState } from '../../components/DashboardShell'
import { ActionButton, LabeledInput, Section, StackScreenShell } from '../../components/builder/BuilderUi'
import { toast } from '../../components/Toast'
import { fetchContractorProfile } from '../../api/profiles'
import { completeUserProfile, updateBusinessLogo, updateProfileImage } from '../../api/auth'
import { uploadLocalFile } from '../../api/upload'
import { imageSource } from '../../api/client'
import { mergeUser } from '../../store/authSlice'
import {
  PORTFOLIO_MAX_IMAGES, PORTFOLIO_MAX_PROJECTS, apiErrorText, normalizePortfolioProjects, profileListString,
  splitEditableList,
} from '../../utils/builderHelpers'
import { COLORS } from '../../theme/tokens'
import { useLanguage } from '../../i18n/LanguageContext'
import { BUSINESS_TYPE_KEYS, EQUIPMENT_OPTION_KEYS, SERVICE_OPTION_KEYS, optionLabel } from '../../i18n/optionKeys'
import { createStyles } from '../../theme/createStyles'
import EmailSection from '../../components/EmailSection'
import PhoneChangeSection from '../../components/PhoneChangeSection'
import { PincodeAreaHint } from '../../components/form'
import PreferenceRows from '../../components/PreferenceRows'
import ProfilePhotoSheet from '../../components/ProfilePhotoSheet'
import { usePincodeAreaLookup } from '../../hooks/usePincodeAreaLookup'
import { userCountry } from '../../utils/countryConfig'
import { builderFieldErrors, digitsOf, fieldErrorsFrom, isIndia } from '../../utils/profileValidation'
import { useIndiaPincodeInput } from '../../utils/indiaPincode'

// GSTIN 36ABCDE1234F1Z5 and PAN ABCDE1234F (web BuilderProfileSettings).
const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/
const PAN_PATTERN = /^[A-Z]{5}\d{4}[A-Z]$/

// Same option lists as web pages/auth/profileConstants.js. Stored values are
// these English strings; anything else a builder saved is kept as it is.
// Only the displayed label is translated (optionKeys), as on the web.
const SERVICE_OPTIONS = ['Residential Construction', 'Commercial Construction', 'Renovation & Remodeling', 'Interior Work', 'Structural Work', 'Plumbing & Electrical']
const EQUIPMENT_OPTIONS = ['Concrete Mixer', 'Excavator', 'Scaffolding', 'Bar Bending Machine', 'Concrete Vibrator', 'Safety Equipment']
const BUSINESS_TYPES = ['Proprietorship', 'Partnership', 'LLP', 'Private Limited', 'Public Limited', 'One Person Company', 'Trust / Society']

const uploadedUrl = (uploaded) => uploaded?.url || uploaded?.file_url || uploaded?.path || ''

function formFromProfile(profile, user) {
  const source = profile || {}
  return {
    name: source.name ?? user?.name ?? '',
    phone: source.phone ?? user?.phone ?? '',
    address: source.address ?? user?.address ?? '',
    pincode: source.pincode ?? user?.pincode ?? '',
    company_name: source.company_name ?? '',
    license_number: source.license_number ?? '',
    experience_years: source.experience_years == null ? '' : String(source.experience_years),
    about: source.about ?? '',
    gstin: source.gstin ?? '',
    pan: source.pan ?? '',
    website: source.website ?? '',
    business_type: source.business_type ?? '',
    registration_year: source.registration_year == null ? '' : String(source.registration_year),
    team_size: source.team_size == null ? '' : String(source.team_size),
    insurance_available: Boolean(source.insurance_available),
    service_locations: profileListString(source.service_locations),
    services_offered: splitEditableList(profileListString(source.services_offered)),
    equipment_owned: splitEditableList(profileListString(source.equipment_owned)),
    completed_project_details: normalizePortfolioProjects(source.completed_project_details || []),
  }
}

function ChipPicker({ label, options, labelKeys, value, onChange }) {
  const { t } = useLanguage()
  const all = [...options, ...value.filter((item) => !options.includes(item))]
  const toggle = (item) => onChange(value.includes(item) ? value.filter((entry) => entry !== item) : [...value, item])
  return (
    <View style={styles.view}>
      <Text style={styles.text}>{label}</Text>
      <View style={styles.view2}>
        {all.map((item) => {
          const on = value.includes(item)
          return (
            <Pressable key={item} onPress={() => toggle(item)} style={[styles.pressable, on ? styles.pressable2 : styles.pressable3]}>
              <Text style={[styles.text2, on ? styles.text3 : styles.text4]}>{optionLabel(t, labelKeys, item)}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

async function pickImage(aspect, t) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!permission.granted) {
    toast.error(t('mobile.account.permissionImage'), { title: t('mobile.account.permissionTitle') })
    return null
  }
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: Boolean(aspect), aspect })
  if (result.canceled) return null
  return result.assets?.[0] || null
}

export default function BuilderProfileSettingsScreen({ navigation }) {
  const [photoOpen, setPhotoOpen] = useState(false)
  const { t } = useLanguage()
  // India PIN field: a letter, symbol or 7th digit is refused whole (utils/indiaPincode).
  const pin = useIndiaPincodeInput()
  const dispatch = useDispatch()
  const user = useSelector((state) => state.auth.user)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState(() => formFromProfile(null, user))
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState('')
  // Messages under each field: this screen's checks first, then the server's.
  const [errors, setErrors] = useState({})
  const country = userCountry(user)
  const india = isIndia(country)
  const { td } = useLanguage()
  // The pincode's area, looked up while it is typed.
  const [branch, setBranch] = useState(null)
  const onAreaResolved = useCallback((area) => {
    const branches = Array.isArray(area?.post_offices) ? area.post_offices : []
    setBranch(branches.length === 1 ? branches[0] : null)
  }, [])

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    setLoadError('')
    try {
      const details = await fetchContractorProfile(user.id)
      setProfile(details)
      setForm(formFromProfile(details, user))
    } catch (error) {
      setLoadError(apiErrorText(error, t('dash.err.loadBuilderProfile')))
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  useEffect(() => { load() }, [load])
    // A number changed in the Mobile number section (verified on WhatsApp) also
  // replaces the one in this form, so a later Save cannot put the old one back.
  useEffect(() => {
    if (user?.phone) setForm((current) => (current && current.phone !== user.phone ? { ...current, phone: user.phone } : current))
  }, [user?.phone])

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => (current[field] ? { ...current, [field]: '' } : current))
  }
  // Looked up only once the builder changes it: the saved pincode is known.
  const pincodeLookup = usePincodeAreaLookup(
    profile && String(form.pincode || '') !== String(profile.pincode ?? user?.pincode ?? '') ? form.pincode : '',
    onAreaResolved,
    country,
  )

  async function save() {
    // Never save without the loaded profile: the payload is the full builder
    // profile, so saving from an empty form would blank every hidden field.
    if (!profile) { toast.error(t('mobile.account.settings.notLoadedSave')); return }
    const localErrors = builderFieldErrors(form, country)
        // GSTIN and PAN formats (web BuilderProfileSettings). Only a value typed now is
    // checked: an older one never blocks another change.
    const gstin = String(form.gstin || '').trim().toUpperCase()
    const pan = String(form.pan || '').trim().toUpperCase()
    if (gstin && gstin !== String(profile.gstin || '').toUpperCase() && !GSTIN_PATTERN.test(gstin)) localErrors.gstin = t('cp.val.gstinFormat')
    if (pan && pan !== String(profile.pan || '').toUpperCase() && !PAN_PATTERN.test(pan)) localErrors.pan = t('cp.val.panFormat')
    // The web's rule: every portfolio project needs a title.
    if ((form.completed_project_details || []).some((project) => !String(project?.title || '').trim())) {
      localErrors.completed_project_details = t('cps.portfolio.titleRequired')
    }
    if (Object.keys(localErrors).length) {
      const shown = Object.fromEntries(Object.entries(localErrors).map(([key, text]) => [key, td(text)]))
      setErrors(shown)
      // Every failing field is highlighted; one at fault is named in the toast.
      const messages = Object.values(shown)
      toast.error(messages.length === 1 ? messages[0] : t('mobile.profile.fixFields'))
      return
    }
    setErrors({})
    setSaving(true)
    toast.hide()
    const current = profile || {}
    // The web's payload, field for field.
    const payload = {
      name: form.name.trim(),
      phone: india ? digitsOf(form.phone) : form.phone.trim(),
      address: form.address.trim(),
      pincode: digitsOf(form.pincode),
      // A changed pincode carries its post office (or area) as the location.
      ...(pincodeLookup.status === 'success'
        ? { location: branch?.display || branch?.name || pincodeLookup.areaDetails?.display || '' }
        : {}),
      gstin: form.gstin.trim().toUpperCase(),
      pan: form.pan.trim().toUpperCase(),
      company_name: form.company_name.trim() || current.company_name || user?.name || '',
      company_logo_url: current.company_logo_url || '',
      profile_image_url: user?.profile_image_url || current.profile_image_url || '',
      license_number: form.license_number.trim(),
      experience_years: Number(form.experience_years || 0),
      about: form.about.trim(),
      website: form.website.trim(),
      business_type: form.business_type,
      registration_year: form.registration_year === '' ? null : Number(form.registration_year),
      team_size: form.team_size.trim(),
      insurance_available: Boolean(form.insurance_available),
      service_locations: profileListString(splitEditableList(form.service_locations)),
      services_offered: profileListString(form.services_offered),
      equipment_owned: profileListString(form.equipment_owned),
      documents: profileListString(current.documents),
      gallery: profileListString(current.gallery),
      completed_project_details: JSON.stringify(normalizePortfolioProjects(form.completed_project_details)),
    }
    try {
      const updatedUser = await completeUserProfile(payload)
      dispatch(mergeUser(updatedUser?.user || updatedUser || {}))
      const refreshed = await fetchContractorProfile(user.id)
      setProfile(refreshed)
      setForm(formFromProfile(refreshed, user))
      toast.success(t('dash.msg.profileSaved'))
    } catch (error) {
      const fields = fieldErrorsFrom(error)
      setErrors(Object.fromEntries(Object.entries(fields).map(([key, text]) => [key, td(String(text))])))
      toast.error(td(apiErrorText(error, t('cps.errSaveChanges'))))
    } finally {
      setSaving(false)
    }
  }

  async function changePhoto(kind) {
    if (!profile) return
    const asset = await pickImage([1, 1], t)
    if (!asset) return
    setUploading(kind)
    toast.info(kind === 'logo' ? t('cp.msg.uploadingLogo') : t('dash.msg.uploadingProfileImage'))
    try {
      const fileUrl = uploadedUrl(await uploadLocalFile(asset, kind === 'logo' ? 'logo.jpg' : 'profile.jpg'))
      if (kind === 'logo') {
        const updatedProfile = await updateBusinessLogo(fileUrl)
        setProfile((currentProfile) => ({ ...(currentProfile || {}), ...(updatedProfile || {}), company_logo_url: updatedProfile?.company_logo_url || fileUrl }))
        toast.success(t('cp.msg.logoUploaded'))
      } else {
        const updated = await updateProfileImage(fileUrl)
        dispatch(mergeUser(updated?.user || updated || { profile_image_url: fileUrl }))
        setProfile((currentProfile) => ({ ...(currentProfile || {}), profile_image_url: fileUrl }))
        toast.success(t('dash.msg.profileImageUpdated'))
      }
    } catch (error) {
      toast.error(apiErrorText(error, t('cps.uploadFailed')))
    } finally {
      setUploading('')
    }
  }

  // ---- Portfolio (completed projects) ---------------------------------------
  const portfolio = form.completed_project_details
  const setPortfolio = (next) => update('completed_project_details', next)
  const updateProject = (index, field, value) => setPortfolio(portfolio.map((item, i) => (i === index ? { ...item, [field]: value } : item)))
  const addProject = () => {
    if (portfolio.length >= PORTFOLIO_MAX_PROJECTS) return
    setPortfolio([...portfolio, { title: '', location: '', description: '', images: [] }])
  }
  const removeProject = (index) => setPortfolio(portfolio.filter((_, i) => i !== index))
  async function addProjectImage(index) {
    if ((portfolio[index]?.images || []).length >= PORTFOLIO_MAX_IMAGES) return
    const asset = await pickImage(null, t)
    if (!asset) return
    setUploading(`portfolio-${index}`)
    try {
      const fileUrl = uploadedUrl(await uploadLocalFile(asset, 'portfolio.jpg'))
      // Functional update: text typed while the photo uploaded is kept.
      setForm((current) => ({
        ...current,
        completed_project_details: current.completed_project_details.map((item, i) => (
          i === index ? { ...item, images: [...(item.images || []), fileUrl].slice(0, PORTFOLIO_MAX_IMAGES) } : item
        )),
      }))
    } catch (error) {
      toast.error(apiErrorText(error, t('cps.uploadFailed')))
    } finally {
      setUploading('')
    }
  }
  const removeProjectImage = (index, url) => setPortfolio(portfolio.map((item, i) => (i === index ? { ...item, images: item.images.filter((image) => image !== url) } : item)))

  // As the web's DeleteAccountSection: the button opens the Delete Account form.
  const openDeleteAccount = () => navigation.navigate('DeleteAccount')


  // The account photo is the user's (the photo sheet updates it there first).
  const photoUrl = user?.profile_image_url || profile?.profile_image_url
  const logoUrl = profile?.company_logo_url

  return (
    <StackScreenShell title={t('ui.profileSettings')} subtitle={t('ps.con.builderProfile')} onBack={() => navigation.goBack()} refreshing={loading && !!profile} onRefresh={load}>
      <Panel title={t('mobile.account.settings.photoAndLogo')}>
        <PanelState loading={loading && !profile} error={loadError} empty={false}>
          <View style={styles.view3}>
            {[
              ['photo', t('ps.eng.profilePhoto'), photoUrl],
              ['logo', t('ps.con.companyLogo'), logoUrl],
            ].map(([kind, label, url]) => (
              <Pressable key={kind} onPress={() => (kind === 'photo' ? setPhotoOpen(true) : changePhoto(kind))} disabled={Boolean(uploading) || (kind === 'logo' && !profile)} style={styles.pressable4}>
                <View style={[styles.view4, uploading === kind ? styles.pressable5 : null]}>
                  {url ? (
                    <Image source={imageSource(url)} style={{ width: 80, height: 80 }} contentFit="cover" />
                  ) : (
                    <View style={styles.view5}>
                      {kind === 'logo' ? <Building2 size={26} color={COLORS.brand[700]} /> : <Text style={styles.text5}>{(user?.name || 'B').slice(0, 1).toUpperCase()}</Text>}
                    </View>
                  )}
                </View>
                <View style={styles.view6}>
                  <Camera size={13} color="#fff" />
                </View>
                <Text style={styles.text6}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </PanelState>
        {/* Language and Dark Mode (no longer in the header), as in every role's profile. */}
        <PreferenceRows style={{ marginTop: 14 }} />
      </Panel>

      <ProfilePhotoSheet visible={photoOpen} onClose={() => setPhotoOpen(false)} />

      <Panel title={t('cps.personalInformation')}>
        <LabeledInput label={`${t('ps.name')} *`} value={form.name} onChangeText={(value) => update('name', value)} maxLength={120} error={errors.name} />
        <LabeledInput
          label={`${t('ps.phoneShort')} *`}
          value={form.phone}
          onChangeText={(value) => update('phone', india ? value.replace(/\D/g, '').slice(0, 10) : value)}
          keyboardType="phone-pad"
          maxLength={india ? 10 : 15}
          error={errors.phone}
        />
        <LabeledInput label={`${t('ps.address')} *`} value={form.address} onChangeText={(value) => update('address', value)} maxLength={500} error={errors.address} />
        <LabeledInput
          label={`${t('ps.pincode')} *`}
          value={form.pincode}
          onChangeText={(value) => (india ? pin.take(value, (next) => update('pincode', next)) : update('pincode', value.replace(/\D/g, '').slice(0, 10)))}
          keyboardType="number-pad"
          maxLength={india ? undefined : 10}
          error={errors.pincode || (india && pin.refused ? t('location.invalid') : undefined)}
        />
        {!errors.pincode ? <PincodeAreaHint lookupState={pincodeLookup} selectedBranch={branch} onSelectBranch={setBranch} /> : null}
              <View style={styles.emailBlock}>
          <PhoneChangeSection />
        </View>
        <View style={styles.emailBlock}>
          <EmailSection />
        </View>
      </Panel>

      <Panel title={t('cps.professionalInformation')}>
        <LabeledInput label={`${t('ps.con.companyName')} *`} value={form.company_name} onChangeText={(value) => update('company_name', value)} maxLength={150} error={errors.company_name} />
        <Text style={styles.text}>{t('ps.businessType')}</Text>
        <View style={styles.view7}>
          {BUSINESS_TYPES.map((item) => {
            const on = form.business_type === item
            return (
              <Pressable key={item} onPress={() => update('business_type', on ? '' : item)} style={[styles.pressable, on ? styles.pressable2 : styles.pressable3]}>
                <Text style={[styles.text2, on ? styles.text3 : styles.text4]}>{optionLabel(t, BUSINESS_TYPE_KEYS, item)}</Text>
              </Pressable>
            )
          })}
        </View>
        <LabeledInput label={`${t('ps.con.licenseNumber')} *`} value={form.license_number} onChangeText={(value) => update('license_number', value)} autoCapitalize="characters" error={errors.license_number} />
        <LabeledInput label={t('ps.gstin')} value={form.gstin} onChangeText={(value) => update('gstin', value.toUpperCase().replace(/\s/g, ''))} autoCapitalize="characters" maxLength={15} error={errors.gstin} />
        <LabeledInput label={t('ps.pan')} value={form.pan} onChangeText={(value) => update('pan', value.toUpperCase().replace(/\s/g, ''))} autoCapitalize="characters" maxLength={10} error={errors.pan} />
        <LabeledInput label={t('ps.website')} value={form.website} onChangeText={(value) => update('website', value.trim())} autoCapitalize="none" keyboardType="url" error={errors.website} />
        <LabeledInput label={t('ps.registrationYear')} value={form.registration_year} onChangeText={(value) => update('registration_year', value.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} error={errors.registration_year} />
        <LabeledInput label={`${t('cps.yearsOfExperience')} *`} value={form.experience_years} onChangeText={(value) => update('experience_years', value.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} error={errors.experience_years} />
        <LabeledInput label={t('ps.con.teamSize')} value={form.team_size} onChangeText={(value) => update('team_size', value)} />
        <View style={styles.view8}>
          <Text style={styles.text8}>{t('cps.insuranceAvailable')}</Text>
          <Switch value={form.insurance_available} onValueChange={(value) => update('insurance_available', value)} trackColor={{ true: COLORS.brand[500] }} />
        </View>
        <LabeledInput label={`${t('ps.eng.about')} *`} hint={t('cps.aboutHint')} value={form.about} onChangeText={(value) => update('about', value)} multiline maxLength={2000} error={errors.about} />
                </Panel>

      <Panel title={t('cps.servicesWork')}>
        <ChipPicker label={`${t('ps.con.servicesOffered')} *`} options={SERVICE_OPTIONS} labelKeys={SERVICE_OPTION_KEYS} value={form.services_offered} onChange={(value) => update('services_offered', value)} />
        {errors.services_offered ? <Text style={styles.fieldError}>{errors.services_offered}</Text> : null}
        <ChipPicker label={t('ps.con.equipmentOwned')} options={EQUIPMENT_OPTIONS} labelKeys={EQUIPMENT_OPTION_KEYS} value={form.equipment_owned} onChange={(value) => update('equipment_owned', value)} />
        <LabeledInput label={`${t('ps.con.serviceLocations')} *`} hint={t('cps.serviceLocationsHint')} value={form.service_locations} onChangeText={(value) => update('service_locations', value)} error={errors.service_locations} />
      </Panel>

      <Panel
        title={`${t('cps.completedProjects')} (${portfolio.length}/${PORTFOLIO_MAX_PROJECTS})`}
        action={portfolio.length < PORTFOLIO_MAX_PROJECTS ? <ActionButton small tone="brandOutline" icon={Plus} label={t('cps.portfolio.add')} onPress={addProject} /> : null}
      >
        {!portfolio.length ? <Text style={styles.text9}>{t('cps.portfolio.empty')}</Text> : null}
        {errors.completed_project_details ? <Text style={[styles.fieldError, { marginTop: 0 }]}>{errors.completed_project_details}</Text> : null}
        {portfolio.map((item, index) => (
          <View key={`portfolio-${index}`} style={styles.view9}>
            <View style={styles.view10}>
              <Text style={styles.text10}>{t('ui.requests.project', { n: index + 1 })}</Text>
              <Pressable onPress={() => removeProject(index)} accessibilityLabel={t('shop.remove')}><Trash2 size={16} color="#e11d48" /></Pressable>
            </View>
            <LabeledInput
              label={t('dash.owner.projectForm.titlePh')}
              value={item.title}
              onChangeText={(value) => updateProject(index, 'title', value)}
              error={errors.completed_project_details && !String(item.title || '').trim() ? errors.completed_project_details : undefined}
            />
            <LabeledInput label={t('ps.location')} value={item.location} onChangeText={(value) => updateProject(index, 'location', value)} />
            <LabeledInput label={t('dash.common.description')} value={item.description} onChangeText={(value) => updateProject(index, 'description', value)} multiline />
            <View style={styles.view2}>
              {(item.images || []).map((url) => (
                <Pressable key={url} onLongPress={() => removeProjectImage(index, url)} onPress={() => removeProjectImage(index, url)} style={styles.pressable6}>
                  <Image source={imageSource(url)} style={{ width: 64, height: 64 }} contentFit="cover" />
                </Pressable>
              ))}
              {(item.images || []).length < PORTFOLIO_MAX_IMAGES ? (
                <Pressable onPress={() => addProjectImage(index)} disabled={Boolean(uploading)} style={[styles.pressable7, styles[uploading === `portfolio-${index}` ? 'pressable5' : '']]}>
                  <ImagePlus size={18} color={COLORS.brand[700]} />
                </Pressable>
              ) : null}
            </View>
            {(item.images || []).length ? <Text style={styles.text11}>{t('mobile.account.tapPhotoToRemove')}</Text> : null}
          </View>
        ))}
        <Text style={styles.text7}>{t('mobile.account.settings.savedWithProfile')}</Text>
      </Panel>

      <Section>
        <ActionButton label={saving ? t('dash.common.saving') : t('dash.engineer.saveProfile')} busy={saving} disabled={loading || !profile || Boolean(uploading)} onPress={save} />
      </Section>

      <Panel title={t('account.delete')}>
        <Text style={styles.text12}>{t('account.deleteSub')}</Text>
        <ActionButton label={t('account.delete')} tone="danger" icon={Trash2} onPress={openDeleteAccount} />
      </Panel>
    </StackScreenShell>
  )
}

const styles = createStyles((c) => ({
  fieldError: { marginTop: -6, marginBottom: 10, fontSize: 11.5, fontWeight: '600', color: '#dc2626' },
  emailBlock: { marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderColor: c.borderSoft },
  view: { marginBottom: 10.5 },
  text: { marginBottom: 5.25, fontSize: 12, lineHeight: 16, fontWeight: '700', color: c.textSecondary },
  view2: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  pressable: { borderRadius: 9999, paddingHorizontal: 10.5, paddingVertical: 5.25 },
  pressable2: { backgroundColor: '#1a5038' },
  pressable3: { borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  text2: { fontSize: 11, fontWeight: '800' },
  text3: { color: '#ffffff' },
  text4: { color: c.textSecondary },
  view3: { flexDirection: 'row', justifyContent: 'space-around' },
  pressable4: { alignItems: 'center' },
  view4: { height: 70, width: 70, overflow: 'hidden', borderRadius: 9999, backgroundColor: c.brandSoftStrong },
  pressable5: { opacity: 0.5 },
  view5: { height: '100%', width: '100%', alignItems: 'center', justifyContent: 'center' },
  text5: { fontSize: 24, lineHeight: 32, fontWeight: '800', color: c.brandTextStrong },
  view6: { marginTop: -17.5, marginLeft: 49, height: 24.5, width: 24.5, alignItems: 'center', justifyContent: 'center', borderRadius: 9999, borderWidth: 2, borderColor: '#ffffff', backgroundColor: '#1a5038' },
  text6: { marginTop: 3.5, fontSize: 12, lineHeight: 16, fontWeight: '700', color: c.textSecondary },
  text7: { fontSize: 11, fontWeight: '600', color: c.textFaint },
  view7: { marginBottom: 10.5, flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  view8: { marginBottom: 10.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, borderWidth: 1, borderColor: c.border, paddingHorizontal: 10.5, paddingVertical: 7 },
  text8: { fontSize: 13, fontWeight: '700', color: c.textSoft },
  text9: { fontSize: 13, fontWeight: '600', color: c.textFaint },
  view9: { marginBottom: 10.5, borderRadius: 16, borderWidth: 1, borderColor: c.border, padding: 10.5 },
  view10: { marginBottom: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  text10: { fontSize: 12, lineHeight: 16, fontWeight: '800', color: c.textMuted },
  pressable6: { height: 56, width: 56, overflow: 'hidden', borderRadius: 8, backgroundColor: c.muted },
  pressable7: { height: 56, width: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: '#9dc5af', backgroundColor: c.brandSoft },
  text11: { marginTop: 3.5, fontSize: 10, color: c.textFaint },
  text12: { marginBottom: 10.5, fontSize: 12, lineHeight: 16, fontWeight: '600', color: c.textMuted },
}))
