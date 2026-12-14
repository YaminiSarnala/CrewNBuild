// The Sell form's detail sections, in the phone's own layout over the web's
// rules (./listingFields): size & rooms in the chosen area unit, the building /
// flat / plot, parking & lift, utilities, RERA / HMDA approvals (with their
// documents; GHMC too), community & possession, amenities. Only the fields the property
// type has are shown (and saved).
import { useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import * as DocumentPicker from 'expo-document-picker'
import {
  BadgeCheck, Building, Car, Check, ChevronDown, FileText, Ruler, Sparkles, Users, Zap,
} from 'lucide-react-native'
import { LabeledInput } from '../builder/BuilderUi'
import { BottomSheet } from './BuyFilters'
import { uploadLocalFile } from '../../api/upload'
import { toast } from '../Toast'
import { useLanguage } from '../../i18n/LanguageContext'
import { FLOOR_TYPE_KEYS } from '../../i18n/optionKeys'
import { floorOptionsForCountry } from '../../utils/floorOptions'
import {
  APPROVAL, BACKUP_TYPES, BASEMENT_CHOICES, DRAINAGE, LENGTH_UNITS, MAINTENANCE_PERIODS, PARKING_TYPES, POSSESSION_STATUS,
  POWER_BACKUP, SQFT, SQYD, TOTAL_FLOOR_CHOICES, WATER_SUPPLY, amenitiesFor, totalFloorsLabel, unitFloorChoices,
  unitFloorLabel, unitFloorValid,
} from './listingFields'
import { COLORS } from '../../theme/tokens'
import { createStyles } from '../../theme/createStyles'

const FURNISHING = ['UNFURNISHED', 'SEMI_FURNISHED', 'FULLY_FURNISHED']
const FACING = [['EAST', 'ui.owner.facingEast'], ['WEST', 'ui.owner.facingWest'], ['NORTH', 'ui.owner.facingNorth'], ['SOUTH', 'ui.owner.facingSouth'], ['NORTH_EAST', 'ui.owner.facingNorthEast'], ['NORTH_WEST', 'ui.owner.facingNorthWest'], ['SOUTH_EAST', 'ui.owner.facingSouthEast'], ['SOUTH_WEST', 'ui.owner.facingSouthWest']]
const DOC_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const DOC_MAX_BYTES = 10 * 1024 * 1024

// ---------------------------------------------------------------- shared pieces

/** A titled card that groups related fields. */
export function FormSection({ Icon, title, children }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionIcon}><Icon size={16} color={COLORS.brand[700]} /></View>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  )
}

/** One choice (tap again to clear when `clearable`), or several with `multi`, as wrapping chips. */
export function OptionChips({ options, value, onChange, multi = false, clearable = false }) {
  return (
    <View style={styles.chips}>
      {options.map((option) => {
        const active = multi ? value.includes(option.id) : option.id === value
        const press = () => {
          if (multi) onChange(active ? value.filter((id) => id !== option.id) : [...value, option.id])
          else onChange(active && clearable ? '' : option.id)
        }
        return (
          <Pressable
            key={option.id || 'none'}
            onPress={press}
            accessibilityRole={multi ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: active }}
            style={[styles.chip, active ? styles.chipOn : null]}
          >
            {active ? <Check size={13} color="#ffffff" strokeWidth={3} /> : null}
            <Text style={[styles.chipText, active ? styles.chipTextOn : null]} numberOfLines={1}>{option.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const Label = ({ children }) => <Text style={styles.label}>{children}</Text>

/** A field that opens a compact list to pick from (floors: up to 200 choices). */
function PickerField({ label, value, options, onChange, invalid }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const current = options.find((option) => option.id === value)
  return (
    <View style={styles.pickerWrap}>
      <Label>{label}</Label>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={[styles.picker, invalid ? styles.pickerInvalid : null]}>
        <Text style={[styles.pickerText, !current ? styles.pickerPlaceholder : null]} numberOfLines={1}>{current ? current.label : t('dash.common.notSet')}</Text>
        <ChevronDown size={16} color={COLORS.slate[400]} />
      </Pressable>
      <BottomSheet visible={open} title={label} onClose={() => setOpen(false)}>
        {[{ id: '', label: t('dash.common.notSet') }, ...options].map((option) => {
          const on = option.id === value
          return (
            <Pressable key={option.id || 'none'} onPress={() => { onChange(option.id); setOpen(false) }} style={({ pressed }) => [styles.option, pressed ? { opacity: 0.6 } : null]}>
              <Text style={[styles.optionText, on ? styles.optionTextOn : null]}>{option.label}</Text>
              {on ? <Check size={18} color={COLORS.brand[700]} /> : null}
            </Pressable>
          )
        })}
      </BottomSheet>
    </View>
  )
}

/** Two inputs side by side (or one, full width, when the other is not shown). */
function Pair({ children }) {
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean)
  if (!items.length) return null
  return <View style={styles.twoCol}>{items.map((item, index) => <View key={index} style={styles.col}>{item}</View>)}</View>
}

// ---------------------------------------------------------------- the sections

/**
 * `fields` = fieldsFor(type, details); `update(field, value)`; `numeric(field)`
 * an onChangeText that keeps digits; `changeUnit(unit)` converts the areas.
 */
export default function ListingExtraFields({ details, fields, update, numeric, changeUnit }) {
  const { t } = useLanguage()
  const has = (field) => fields.has(field)
  const yesNo = [{ id: true, label: t('dash.common.yes') }, { id: false, label: t('dash.common.no') }]
  const bool = (field) => (
    <View key={field}>
      <Label>{t(`property.field.${field}`)}</Label>
      <OptionChips options={yesNo} value={details[field]} clearable onChange={(value) => update(field, value === '' ? null : value)} />
    </View>
  )
  const choice = (field, values, prefix) => (
    <View key={field}>
      <Label>{t(`property.field.${field}`)}</Label>
      <OptionChips options={values.map((id) => ({ id, label: t(`${prefix}.${id}`) }))} value={details[field]} clearable onChange={(value) => update(field, value)} />
    </View>
  )
  const unitShort = t(`property.areaUnitShort.${details.area_unit === SQYD ? 'sqyd' : 'sqft'}`)
  const area = (field, label = t(`property.field.${field}`)) => has(field)
    ? <LabeledInput key={field} label={`${label} (${unitShort})`} value={details[field]} onChangeText={numeric(field)} keyboardType="decimal-pad" />
    : null
  const count = (field, label = t(`property.field.${field}`)) => has(field)
    ? <LabeledInput key={field} label={label} value={details[field]} onChangeText={(value) => update(field, value.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} />
    : null
  const text = (field, maxLength) => has(field)
    ? <LabeledInput key={field} label={t(`property.field.${field}`)} value={details[field]} onChangeText={(value) => update(field, value)} maxLength={maxLength} />
    : null
  const lengthUnit = (field) => (
    <View key={field}>
      <Label>{t(`property.field.${field}`)}</Label>
      <OptionChips options={LENGTH_UNITS.map((id) => ({ id, label: t(`property.lengthUnit.${id}`) }))} value={details[field]} clearable onChange={(value) => update(field, value)} />
    </View>
  )

  const plot = details.property_type === 'PLOT'
  const floorOk = !has('unit_floor') || unitFloorValid(details.unit_floor, details.total_floors, details.basement_levels)
  const buildingFields = ['apartment_name', 'unit_number', 'total_floors', 'basement_levels', 'unit_floor', 'plot_number', 'plot_length', 'road_width', 'is_corner']
  const showBuilding = buildingFields.some(has)

  return (
    <>
      {/* Size & rooms */}
      <FormSection Icon={Ruler} title={t('mobile.propertyForm.details')}>
        <Label>{t('property.field.area_unit')}</Label>
        <View style={styles.segment}>
          {[[SQFT, 'property.areaUnit.sqft'], [SQYD, 'property.areaUnit.sqyd']].map(([unit, key]) => {
            const on = (details.area_unit || SQFT) === unit
            return (
              <Pressable key={unit} onPress={() => changeUnit(unit)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.segmentItem, on ? styles.segmentOn : null]}>
                <Text style={[styles.segmentText, on ? styles.segmentTextOn : null]}>{t(key)}</Text>
              </Pressable>
            )
          })}
        </View>
        {plot ? area('land_area', t('property.field.plot_area')) : null}
        <Pair>{area('carpet_area')}{area('built_up_area')}</Pair>
        <Pair>{area('super_built_up_area')}{!plot ? area('land_area') : null}</Pair>
        {has('uds_area') ? (
          <>
            {area('uds_area')}
            <LabeledInput label={t('property.field.uds_details')} value={details.uds_details} onChangeText={(value) => update('uds_details', value)} maxLength={2000} multiline />
          </>
        ) : null}
        <Pair>{count('bedrooms', t('property.bedrooms'))}{count('bathrooms', t('property.bathrooms'))}</Pair>
        <Pair>{count('kitchens')}{count('balconies')}</Pair>
        {has('floor_type') ? (
          <>
            <Label>{t('property.field.floor_type')}</Label>
            <OptionChips
              options={floorOptionsForCountry(details.country).map((option) => ({ id: option.value, label: FLOOR_TYPE_KEYS[option.value] ? t(FLOOR_TYPE_KEYS[option.value]) : option.label }))}
              value={details.floor_type}
              clearable
              onChange={(value) => update('floor_type', value)}
            />
          </>
        ) : null}
        {count('age_years', t('property.age'))}
        {has('furnishing') ? (
          <>
            <Label>{t('property.furnishing')}</Label>
            <OptionChips options={FURNISHING.map((id) => ({ id, label: t(`property.furnishing.${id}`) }))} value={details.furnishing} clearable onChange={(value) => update('furnishing', value)} />
          </>
        ) : null}
        <Label>{t('property.facing')}</Label>
        <OptionChips options={FACING.map(([id, key]) => ({ id, label: t(key) }))} value={details.facing} clearable onChange={(value) => update('facing', value)} />
      </FormSection>

      {/* The building / flat / plot */}
      {showBuilding ? (
        <FormSection Icon={Building} title={t('property.section.details')}>
          {text('apartment_name', 160)}
          {text('unit_number', 40)}
          {text('plot_number', 40)}
          <Pair>
            {has('total_floors') ? (
              <PickerField
                label={t('property.field.total_floors')}
                value={details.total_floors}
                options={TOTAL_FLOOR_CHOICES.map((n) => ({ id: String(n), label: totalFloorsLabel(t, n) }))}
                onChange={(value) => update('total_floors', value)}
              />
            ) : null}
            {has('basement_levels') ? (
              <PickerField
                label={t('property.field.basement_levels')}
                value={details.basement_levels}
                options={BASEMENT_CHOICES.map((n) => ({ id: String(n), label: n === 0 ? t('property.floor.noBasement') : t('property.floor.basements', { count: n }) }))}
                onChange={(value) => update('basement_levels', value)}
              />
            ) : null}
          </Pair>
          {has('unit_floor') ? (
            <>
              <PickerField
                label={t('property.field.unit_floor')}
                value={details.unit_floor}
                invalid={!floorOk}
                options={unitFloorChoices(details.total_floors, details.basement_levels, details.unit_floor).map((n) => ({ id: String(n), label: unitFloorLabel(t, n) }))}
                onChange={(value) => update('unit_floor', value)}
              />
              {!floorOk ? <Text style={styles.error}>{t('property.form.unitFloorInvalid')}</Text> : null}
            </>
          ) : null}
          {has('plot_length') ? (
            <>
              <Pair>
                <LabeledInput label={t('property.field.plot_length')} value={details.plot_length} onChangeText={numeric('plot_length')} keyboardType="decimal-pad" />
                <LabeledInput label={t('property.field.plot_width')} value={details.plot_width} onChangeText={numeric('plot_width')} keyboardType="decimal-pad" />
              </Pair>
              {lengthUnit('plot_dimension_unit')}
            </>
          ) : null}
          {has('road_width') ? (
            <>
              <LabeledInput label={t('property.field.road_width')} value={details.road_width} onChangeText={numeric('road_width')} keyboardType="decimal-pad" />
              {lengthUnit('road_width_unit')}
            </>
          ) : null}
          {has('is_corner') ? bool('is_corner') : null}
          {has('has_boundary_wall') ? bool('has_boundary_wall') : null}
        </FormSection>
      ) : null}

      {/* Parking & lift */}
      {has('parking_available') || has('lift_available') ? (
        <FormSection Icon={Car} title={t('property.section.parking')}>
          {has('parking_available') ? bool('parking_available') : null}
          <Pair>{count('covered_parking')}{count('open_parking')}</Pair>
          {has('parking_type') ? choice('parking_type', PARKING_TYPES, 'property.parkingType') : null}
          {has('lift_available') ? bool('lift_available') : null}
          {count('lift_count')}
        </FormSection>
      ) : null}

      {/* Power, water, drainage */}
      {has('water_supply') ? (
        <FormSection Icon={Zap} title={t('property.section.utilities')}>
          {has('power_backup') ? choice('power_backup', POWER_BACKUP, 'property.powerBackup') : null}
          {has('backup_type') ? choice('backup_type', BACKUP_TYPES, 'property.backupType') : null}
          {choice('water_supply', WATER_SUPPLY, 'property.waterSupply')}
          {has('electricity_available') ? bool('electricity_available') : null}
          {has('drainage') ? choice('drainage', DRAINAGE, 'property.drainage') : null}
        </FormSection>
      ) : null}

      {/* RERA / HMDA / GHMC */}
      {has('rera_status') ? (
        <FormSection Icon={BadgeCheck} title={t('property.section.approvals')}>
          {['rera', 'hmda', 'ghmc'].map((kind) => (
            <View key={kind} style={kind !== 'rera' ? styles.divided : null}>
              {choice(`${kind}_status`, APPROVAL, 'property.approval')}
              {has(`${kind}_number`) ? text(`${kind}_number`, 60) : null}
              {has(`${kind}_document_url`) ? (
                <ApprovalDocument kind={kind} url={details[`${kind}_document_url`]} onChange={(url) => update(`${kind}_document_url`, url)} />
              ) : null}
            </View>
          ))}
        </FormSection>
      ) : null}

      {/* Community & possession */}
      {has('is_gated') || has('maintenance_amount') || has('possession_status') ? (
        <FormSection Icon={Users} title={t('property.section.community')}>
          {has('is_gated') ? bool('is_gated') : null}
          {has('has_security') ? bool('has_security') : null}
          {has('maintenance_amount') ? (
            <>
              <LabeledInput label={t('property.field.maintenance_amount')} value={details.maintenance_amount} onChangeText={numeric('maintenance_amount')} keyboardType="decimal-pad" />
              {choice('maintenance_period', MAINTENANCE_PERIODS, 'property.maintenancePeriod')}
            </>
          ) : null}
          {has('possession_status') ? choice('possession_status', POSSESSION_STATUS, 'property.possession') : null}
        </FormSection>
      ) : null}

      {/* Amenities */}
      {has('amenities') ? (
        <FormSection Icon={Sparkles} title={t('property.field.amenities')}>
          <OptionChips
            multi
            options={amenitiesFor(details.property_type).map((id) => ({ id, label: t(`property.amenity.${id}`) }))}
            value={details.amenities || []}
            onChange={(value) => update('amenities', value)}
          />
        </FormSection>
      ) : null}
    </>
  )
}

/** The RERA / HMDA certificate: PDF or image, up to 10 MB, private to the seller. */
function ApprovalDocument({ kind, url, onChange }) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const name = t(`property.document.${kind}`)
  const pick = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: DOC_TYPES, copyToCacheDirectory: true, multiple: false })
    const asset = result.canceled ? null : result.assets?.[0]
    if (!asset) return
    if (asset.size && asset.size > DOC_MAX_BYTES) {
      toast.error(t('property.document.note'))
      return
    }
    setBusy(true)
    try {
      const uploaded = await uploadLocalFile({ uri: asset.uri, fileName: asset.name, mimeType: asset.mimeType }, `${kind}.pdf`)
      const next = uploaded?.url || uploaded?.file_url || uploaded?.path || ''
      if (next) onChange(next)
    } catch {
      toast.error(t('property.document.failed', { name }))
    } finally {
      setBusy(false)
    }
  }
  return (
    <View style={styles.doc}>
      <View style={styles.docIcon}><FileText size={18} color={COLORS.brand[700]} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.docTitle}>{name}{url ? '  ✓' : ''}</Text>
        <Text style={styles.note}>{busy ? t('property.document.uploading', { name }) : t('property.document.note')}</Text>
      </View>
      {busy ? <ActivityIndicator color={COLORS.brand[700]} /> : (
        <View style={styles.docActions}>
          {/* Short labels (the card's title names the document); the full name for screen readers. */}
          <Pressable onPress={pick} hitSlop={6} accessibilityLabel={t(url ? 'property.document.replace' : 'property.document.upload', { name })}>
            <Text style={styles.link}>{url ? t('location.change') : t('dash.common.upload')}</Text>
          </Pressable>
          {url ? (
            <Pressable onPress={() => onChange('')} hitSlop={6} accessibilityLabel={t('property.document.remove', { name })}>
              <Text style={styles.linkDanger}>{t('shop.remove')}</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  )
}

const styles = createStyles((c) => ({
  section: { borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 16 },
  sectionHead: { marginBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  sectionTitle: { flex: 1, fontSize: 15.5, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  label: { marginTop: 4, marginBottom: 8, fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.textSecondary },
  note: { fontSize: 11.5, lineHeight: 16, fontFamily: 'Inter_400Regular', color: c.textFaint },
  error: { marginTop: -4, marginBottom: 10, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: '#dc2626' },
  link: { fontSize: 13, fontFamily: 'Inter_700Bold', color: COLORS.brand[700] },
  linkDanger: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#e11d48' },
  divided: { marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderColor: c.borderSoft },

  chips: { marginBottom: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { borderColor: '#1a5038', backgroundColor: '#1a5038' },
  chipText: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.text },
  chipTextOn: { color: '#ffffff' },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, minWidth: 0 },

  segment: { marginBottom: 14, flexDirection: 'row', borderRadius: 12, backgroundColor: c.canvas, borderWidth: 1, borderColor: c.border, padding: 3 },
  segmentItem: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: '#1a5038' },
  segmentText: { fontSize: 13.5, fontFamily: 'Inter_600SemiBold', color: c.textSecondary },
  segmentTextOn: { color: '#ffffff' },

  pickerWrap: { marginBottom: 12 },
  picker: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 12 },
  pickerInvalid: { borderColor: '#dc2626' },
  pickerText: { flex: 1, fontSize: 14, fontFamily: 'Inter_500Medium', color: c.text },
  pickerPlaceholder: { color: c.textMuted },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderColor: c.borderSoft },
  optionText: { fontSize: 15, fontFamily: 'Inter_500Medium', color: c.text },
  optionTextOn: { fontFamily: 'Inter_700Bold', color: c.brandTextStrong },

  doc: { marginBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border, padding: 12 },
  docIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brandSoft },
  docTitle: { fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text },
  docActions: { alignItems: 'flex-end', gap: 8 },
}))
