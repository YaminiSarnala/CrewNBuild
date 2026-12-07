// Port of the web src/pages/site/EstimateCalculator.jsx (public "Get Estimate").
//
// Two steps, as on the web: 1 the location (state, city, PIN), 2 the project
// specification. The PIN is checked against the chosen state AND city through
// the India Post lookup (utils/estimateLocationMatch.js, copied from the web) and
// Next stays off until it matches. POST /estimates/public-calculate verifies the
// location again on the server before calculating; a location refusal comes
// back as detail.code and returns to step 1 with the same message.
//
// Every figure shown comes from the response: the total, the range, the rate,
// the resource split (`resource_allocation`, a ring), the cost per build phase
// (`cost_phases`, bars) and the summary rows. Nothing is computed here except
// the percentages beside the chart rows, recomputed from the amounts.
// The web's Print button is left out (no print on a phone); Share uses the
// system share sheet.
import { useMemo, useState } from 'react'
import { View, Text, ScrollView, Pressable, KeyboardAvoidingView, Share } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle } from 'react-native-svg'
import { ArrowLeft, Calculator, ChevronLeft, ChevronRight, RotateCcw, Share2 } from 'lucide-react-native'
import { Field } from '../components/Field'
import { PincodeAreaHint, SelectField } from '../components/form'
import { PrimaryButton, GhostButton, Eyebrow } from '../components/ui'
import { useLanguage } from '../i18n/LanguageContext'
import { calculateVerifiedEstimate } from '../api/estimates'
import { usePincodeAreaLookup } from '../hooks/usePincodeAreaLookup'
import { FLOOR_OPTIONS, floorOption } from '../utils/floorOptions'
import { projectCityOptions, projectStateOptions } from '../utils/projectLocations'
import { ESTIMATE_LOCATION, evaluateEstimateLocation } from '../utils/estimateLocationMatch'
import { SHADOW } from '../theme/tokens'
import { createStyles } from '../theme/createStyles'

// The web estimate is India only (its country list has India alone).
const COUNTRY = 'India'

const FLOOR_KEYS = {
  G: 'site.estimate.floor.g',
  'G+1': 'site.estimate.floor.g1',
  'G+2': 'site.estimate.floor.g2',
  'G+3': 'site.estimate.floor.g3',
  'G-1': 'site.estimate.floor.gm1',
  'G-2': 'site.estimate.floor.gm2',
  'G-3': 'site.estimate.floor.gm3',
  DUPLEX: 'site.estimate.floor.duplex',
  MANSION: 'site.estimate.floor.mansion',
}

// Physical unit conversion, not pricing data: the backend's `plot_area` is
// always square feet.
const SQ_FT_PER_SQ_METER = 10.7639
const UNIT_SQFT = 'SQFT'
const UNIT_SQM = 'SQM'
function toSquareFeet(area, unit) {
  const value = Number(area)
  if (!Number.isFinite(value) || value <= 0) return 0
  return unit === UNIT_SQM ? value * SQ_FT_PER_SQ_METER : value
}

const TOTAL_STEPS = 2
const PIN_LENGTH = 6

// The message for each location outcome, also used for the server's refusal codes.
const LOCATION_MESSAGE_KEYS = {
  [ESTIMATE_LOCATION.INVALID_PIN]: 'site.estimate.loc.invalidPin',
  [ESTIMATE_LOCATION.NOT_FOUND]: 'site.estimate.loc.notFound',
  [ESTIMATE_LOCATION.STATE_MISMATCH]: 'site.estimate.loc.stateMismatch',
  [ESTIMATE_LOCATION.CITY_MISMATCH]: 'site.estimate.loc.cityMismatch',
  [ESTIMATE_LOCATION.CITY_UNCONFIRMED]: 'site.estimate.loc.cityUnconfirmed',
  [ESTIMATE_LOCATION.UNAVAILABLE]: 'site.estimate.loc.unavailable',
}

// Slice colours in the web's fixed, colour-blind-checked order; a row past the
// list takes the neutral rather than repeating a hue.
const SLICE_COLOURS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#4a3aa7', '#e34948']
const SLICE_NEUTRAL = '#61736a'
const sliceColour = (index) => SLICE_COLOURS[index] ?? SLICE_NEUTRAL

// Ring geometry (web DONUT_*). ~2px of surface between slices.
const DONUT_SIZE = 176
const DONUT_RADIUS = 62
const DONUT_STROKE = 26
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS
const DONUT_GAP = 2

const AXIS_FRACTIONS = [0, 0.25, 0.5, 0.75, 1]

const EMPTY_FORM = {
  state: '',
  city: '',
  pincode: '',
  area: '',
  unit: UNIT_SQFT,
  floors: 'G',
  construction_type: 'CONTRACTOR',
  building_type: 'RESIDENTIAL',
  finishing_type: 'standard',
  budget: 0,
}

const formatMoney = (value) => `₹${Math.round(Number(value || 0)).toLocaleString('en-IN')}`

function Choice({ options, value, onChange }) {
  return (
    <View style={styles.choice}>
      {options.map((option) => {
        const active = option.value === value
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.choiceItem, active ? styles.choiceItemOn : null, active ? SHADOW.card : undefined]}
          >
            <Text style={[styles.choiceText, active ? styles.choiceTextOn : null]}>{option.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

function Card({ title, note, right, children }) {
  return (
    <View style={[styles.card, SHADOW.card]}>
      {title ? (
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>{title}</Text>
          {right}
        </View>
      ) : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {children}
    </View>
  )
}

export default function EstimateScreen({ navigation }) {
  const insets = useSafeAreaInsets()
  const { t } = useLanguage()
  const [step, setStep] = useState(1)
  const [form, setForm] = useState(EMPTY_FORM)
  const [result, setResult] = useState(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }))

  const stateOptions = useMemo(() => projectStateOptions(COUNTRY), [])
  const cityOptions = useMemo(() => projectCityOptions(COUNTRY, form.state), [form.state])
  const lookupState = usePincodeAreaLookup(form.pincode, undefined, COUNTRY)

  // Worked out afresh on every render from what is on screen, never stored.
  const locationCheck = evaluateEstimateLocation({
    country: COUNTRY,
    state: form.state,
    city: form.city,
    pincode: form.pincode,
    lookupState,
    cityOptions,
  })
  const locationVerified = locationCheck.status === ESTIMATE_LOCATION.VERIFIED
  const pinTyped = form.pincode.length === PIN_LENGTH
  const locationNote = (() => {
    if (locationVerified) return ''
    if (lookupState.status === 'loading' && form.state && form.city) return t('site.estimate.loc.verifying')
    if (locationCheck.status === ESTIMATE_LOCATION.INVALID_PIN) return pinTyped ? t('site.estimate.loc.invalidPin') : ''
    const key = LOCATION_MESSAGE_KEYS[locationCheck.status]
    return key ? t(key) : ''
  })()
  const locationWarning = Boolean(locationNote) && lookupState.status !== 'loading'

  const goToSpecification = () => {
    if (!form.state) return setMessage(t('site.estimate.errState'))
    if (!form.city) return setMessage(t('site.estimate.errCity'))
    // Re-checked at the press against the values on screen.
    if (!locationVerified) {
      if (locationCheck.status === ESTIMATE_LOCATION.PENDING) return setMessage(t('site.estimate.loc.verifying'))
      return setMessage(t(LOCATION_MESSAGE_KEYS[locationCheck.status] || 'site.estimate.loc.unavailable'))
    }
    setMessage('')
    return setStep(2)
  }

  const resetAll = () => {
    setForm(EMPTY_FORM)
    setResult(null)
    setMessage('')
    setStep(1)
  }

  const calculate = async () => {
    setMessage('')
    setResult(null)
    const squareFeet = toSquareFeet(form.area, form.unit)
    const selectedFloor = floorOption(form.floors)
    if (squareFeet <= 0) return setMessage(t('site.estimate.errArea'))
    if (!selectedFloor) return setMessage(t('site.estimate.errFloor'))
    if (!locationVerified) {
      setStep(1)
      return setMessage(t(LOCATION_MESSAGE_KEYS[locationCheck.status] || 'site.estimate.loc.verifying'))
    }
    setBusy(true)
    try {
      setResult(await calculateVerifiedEstimate({
        country: COUNTRY,
        state: form.state,
        city: form.city,
        pincode: form.pincode,
        plot_area: squareFeet,
        floors: selectedFloor.floors,
        floor_type: selectedFloor.value,
        construction_type: form.construction_type,
        building_type: form.building_type,
        finishing_type: form.finishing_type,
        budget: form.budget,
      }))
    } catch (error) {
      const detail = error?.response?.data?.detail
      const locationKey = LOCATION_MESSAGE_KEYS[detail?.code]
      if (locationKey) {
        setStep(1)
        setMessage(t(locationKey))
      } else {
        setMessage((typeof detail === 'string' && detail) || t('site.estimate.errCalc'))
      }
    } finally {
      setBusy(false)
    }
    return undefined
  }

  const floorLabel = (value) => {
    const key = FLOOR_KEYS[value]
    if (key) return t(key)
    const floors = Number(value || 1)
    return `${floors} ${floors === 1 ? t('site.estimate.result.floor') : t('site.estimate.result.floors')}`
  }

  // Cost by resource, exactly as the endpoint broke it down.
  const allocation = (Array.isArray(result?.resource_allocation) ? result.resource_allocation : [])
    .map((row) => ({ label: row.name, amount: Number(row.amount || 0) }))
  const allocationTotal = allocation.reduce((sum, row) => sum + row.amount, 0)
  const slices = allocation.reduce((list, row, index) => {
    const previous = list[list.length - 1]
    const percent = allocationTotal > 0 ? (row.amount / allocationTotal) * 100 : 0
    return [...list, { ...row, percent, offset: previous ? previous.offset + previous.percent : 0, colour: sliceColour(index) }]
  }, [])

  // Cost per build phase (falls back to the older three-stage view).
  const phases = Array.isArray(result?.cost_phases) && result.cost_phases.length > 0
    ? result.cost_phases
    : (Array.isArray(result?.construction_stages) ? result.construction_stages : [])
  const phaseRows = phases.map((phase) => ({ ...phase, percent: Number(phase.share || 0) * 100 }))
  const phasePeak = phaseRows.reduce((peak, row) => Math.max(peak, row.percent), 0)
  const phaseAxisMax = Math.max(5, Math.ceil(phasePeak / 5) * 5)

  const convertedArea = toSquareFeet(form.area, form.unit)
  const areaHint = form.unit === UNIT_SQM && convertedArea > 0
    ? t('site.estimate.areaConverted', { value: Math.round(convertedArea).toLocaleString('en-IN') })
    : t('site.estimate.areaHint')

  const share = async () => {
    if (!result) return
    const summary = [
      t('site.estimate.shareTitle'),
      `${t('site.estimate.result.total')}: ${formatMoney(result.estimated_cost)}`,
      `${t('site.estimate.result.perSqft')}: ${formatMoney(result.rate_per_sqft)}`,
      `${t('site.estimate.result.builtUp')}: ${Number(result.built_up_area).toLocaleString('en-IN')} sq.ft`,
      `${t('site.estimate.result.rateZone')}: ${result.rate_zone}`,
      ...allocation.map((row) => `${row.label}: ${formatMoney(row.amount)}`),
    ].join('\n')
    try {
      await Share.share({ title: t('site.estimate.shareTitle'), message: summary })
    } catch {
      setMessage(t('site.estimate.shareFailed'))
    }
  }

  const summaryRows = result
    ? [
      [t('site.estimate.result.floorConfig'), floorLabel(result.floor_type)],
      [t('site.estimate.result.builtUp'), `${Number(result.built_up_area).toLocaleString('en-IN')} sq.ft`],
      [t('site.estimate.result.rateZone'), result.rate_zone],
      [t('site.estimate.result.locationAdj'), `${Math.round(Number(result.location_multiplier || 0) * 100)}%`],
      [t('site.estimate.result.subtotal'), formatMoney(result.construction_subtotal)],
      [t('site.estimate.result.contingency'), formatMoney(result.contingency_estimate)],
      [t('site.estimate.result.duration'), t('site.estimate.result.days', { days: result.estimated_duration_days })],
    ]
    : []

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} accessibilityLabel="Back" style={styles.back}>
            <ArrowLeft size={20} color="#ffffff" />
          </Pressable>
          <Text style={styles.headerTitle}>{t('site.estimate.title')}</Text>
        </View>
      </View>

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
        >
          <Eyebrow>{t('site.estimate.badge')}</Eyebrow>
          <Text style={styles.sub}>{t('site.estimate.sub')}</Text>

          {!result ? (
            <Card>
              {/* Step header: 1 · 2, and "Step n of 2". */}
              <View style={styles.steps}>
                <View style={styles.stepDots}>
                  {[1, 2].map((index) => (
                    <View key={index} style={[styles.stepDot, step === index ? styles.stepDotOn : null]}>
                      <Text style={[styles.stepDotText, step === index ? styles.stepDotTextOn : null]}>{index}</Text>
                    </View>
                  ))}
                  <Text style={styles.stepName}>{step === 1 ? t('site.estimate.stepLocation') : t('site.estimate.details')}</Text>
                </View>
                <Text style={styles.stepCount}>{t('site.estimate.step', { current: step, total: TOTAL_STEPS })}</Text>
              </View>

              {step === 1 ? (
                <>
                  <SelectField
                    label={t('site.estimate.country')}
                    value={COUNTRY}
                    options={[{ value: COUNTRY, label: t('country.india') }]}
                    onChange={() => {}}
                    disabled
                  />
                  <SelectField
                    label={t('site.estimate.state')}
                    value={form.state}
                    placeholder={t('site.estimate.statePh')}
                    options={stateOptions.map((value) => ({ value, label: value }))}
                    onChange={(value) => { setMessage(''); setForm((current) => ({ ...current, state: value, city: '' })) }}
                  />
                  <SelectField
                    label={t('site.estimate.city')}
                    value={form.city}
                    placeholder={form.state ? t('site.estimate.cityPh') : t('site.estimate.cityFirst')}
                    options={cityOptions.map((value) => ({ value, label: value }))}
                    onChange={(value) => { setMessage(''); update('city', value) }}
                    disabled={!form.state}
                  />
                  <Field
                    label={t('site.estimate.pincode')}
                    value={form.pincode}
                    onChangeText={(value) => { setMessage(''); update('pincode', value.replace(/\D/g, '').slice(-PIN_LENGTH)) }}
                    placeholder="500001"
                    keyboardType="number-pad"
                    maxLength={PIN_LENGTH}
                  />
                  <PincodeAreaHint lookupState={lookupState} />
                  {/* The PIN checked against the chosen state AND city. */}
                  {locationNote || !locationVerified ? (
                    <Text
                      accessibilityRole={locationWarning ? 'alert' : undefined}
                      style={[styles.locationNote, locationWarning ? styles.locationWarning : null]}
                    >
                      {locationNote || t('site.estimate.loc.needAll')}
                    </Text>
                  ) : null}
                </>
              ) : (
                <>
                  <Field
                    label={t('site.estimate.area')}
                    value={form.area}
                    onChangeText={(value) => update('area', value.replace(/[^\d.]/g, ''))}
                    placeholder={t('site.estimate.areaPh')}
                    keyboardType="decimal-pad"
                  />
                  <Choice
                    value={form.unit}
                    onChange={(value) => update('unit', value)}
                    options={[
                      { value: UNIT_SQFT, label: t('site.estimate.unitSqft') },
                      { value: UNIT_SQM, label: t('site.estimate.unitSqm') },
                    ]}
                  />
                  <Text style={styles.hint}>{areaHint}</Text>
                  <SelectField
                    label={t('site.estimate.floors')}
                    value={form.floors}
                    options={FLOOR_OPTIONS.map((option) => ({ value: option.value, label: floorLabel(option.value) }))}
                    onChange={(value) => update('floors', value)}
                  />
                  <Text style={styles.label}>{t('site.estimate.buildingType')}</Text>
                  <Choice
                    value={form.building_type}
                    onChange={(value) => update('building_type', value)}
                    options={[
                      { value: 'RESIDENTIAL', label: t('site.estimate.buildingRes') },
                      { value: 'COMMERCIAL', label: t('site.estimate.buildingComm') },
                    ]}
                  />
                  <Text style={styles.label}>{t('site.estimate.finishing')}</Text>
                  <Choice
                    value={form.finishing_type}
                    onChange={(value) => update('finishing_type', value)}
                    options={[
                      { value: 'standard', label: t('site.estimate.finStd') },
                      { value: 'premium', label: t('site.estimate.finPrem') },
                    ]}
                  />
                </>
              )}

              {message ? <Text style={styles.message}>{message}</Text> : null}

              <View style={styles.actions}>
                {step === 1 ? (
                  <PrimaryButton
                    label={t('site.estimate.next')}
                    onPress={goToSpecification}
                    disabled={!locationVerified}
                    icon={<ChevronRight size={16} color="#ffffff" />}
                    style={styles.grow}
                  />
                ) : (
                  <>
                    <GhostButton
                      label={t('site.estimate.back')}
                      onPress={() => { setMessage(''); setStep(1) }}
                      icon={<ChevronLeft size={16} color="#1a5038" />}
                    />
                    <PrimaryButton
                      label={busy ? t('site.estimate.calculating') : t('site.estimate.calc')}
                      onPress={calculate}
                      loading={busy}
                      icon={<Calculator size={16} color="#ffffff" />}
                      style={styles.grow}
                    />
                  </>
                )}
              </View>
              <GhostButton label={t('site.estimate.reset')} onPress={resetAll} icon={<RotateCcw size={15} color="#1a5038" />} full />
            </Card>
          ) : (
            <>
              <View style={[styles.total, SHADOW.float]}>
                <Text style={styles.totalLabel}>{t('site.estimate.result.total')}</Text>
                <Text style={styles.totalValue}>{formatMoney(result.estimated_cost)}</Text>
                <Text style={styles.totalRange}>
                  {t('site.estimate.result.range', {
                    low: formatMoney(result.estimated_range_low),
                    high: formatMoney(result.estimated_range_high),
                  })}
                </Text>
                <View style={styles.totalRate}>
                  <Text style={styles.totalLabel}>{t('site.estimate.result.perSqft')}</Text>
                  <Text style={styles.rateValue}>{formatMoney(result.rate_per_sqft)}</Text>
                </View>
              </View>

              {slices.length ? (
                <Card title={t('site.estimate.result.allocationIndicative')} note={t('site.estimate.result.allocationNote')}>
                  <View style={styles.donutWrap}>
                    <Svg width={DONUT_SIZE} height={DONUT_SIZE} style={{ transform: [{ rotate: '-90deg' }] }}>
                      {slices.map((slice) => {
                        const length = Math.max((slice.percent / 100) * DONUT_CIRCUMFERENCE - DONUT_GAP, 0)
                        return (
                          <Circle
                            key={slice.label}
                            cx={DONUT_SIZE / 2}
                            cy={DONUT_SIZE / 2}
                            r={DONUT_RADIUS}
                            fill="none"
                            stroke={slice.colour}
                            strokeWidth={DONUT_STROKE}
                            strokeDasharray={`${length} ${DONUT_CIRCUMFERENCE}`}
                            strokeDashoffset={-(slice.offset / 100) * DONUT_CIRCUMFERENCE}
                          />
                        )
                      })}
                    </Svg>
                  </View>
                  {/* Every slice named and valued, so identity never rests on colour. */}
                  {slices.map((slice) => (
                    <View key={slice.label} style={styles.legendRow}>
                      <View style={[styles.legendDot, { backgroundColor: slice.colour }]} />
                      <Text style={styles.legendLabel} numberOfLines={1}>{slice.label}</Text>
                      <Text style={styles.legendAmount}>{formatMoney(slice.amount)}</Text>
                      <Text style={styles.legendPercent}>{`${slice.percent.toFixed(0)}%`}</Text>
                    </View>
                  ))}
                </Card>
              ) : null}

              {phaseRows.length ? (
                <Card
                  title={t('site.estimate.result.stages')}
                  right={(
                    <View style={styles.durationPill}>
                      <Text style={styles.durationText}>{t('site.estimate.result.overallDuration', { days: result.estimated_duration_days })}</Text>
                    </View>
                  )}
                >
                  <Text style={styles.note}>{t('site.estimate.result.stagesNote')}</Text>
                  <Text style={styles.note}>{t('site.estimate.result.stagesSameTotal')}</Text>
                  {phaseRows.map((phase) => (
                    <View key={phase.name} style={styles.phase}>
                      <View style={styles.phaseTop}>
                        <Text style={styles.phaseName} numberOfLines={1}>{phase.name}</Text>
                        <Text style={styles.phaseAmount}>{formatMoney(phase.amount)}</Text>
                        <Text style={styles.phasePercent}>{`${phase.percent.toFixed(1)}%`}</Text>
                      </View>
                      <View style={styles.track}>
                        {AXIS_FRACTIONS.slice(1, -1).map((fraction) => (
                          <View key={fraction} style={[styles.gridline, { left: `${fraction * 100}%` }]} />
                        ))}
                        <View style={[styles.bar, { width: `${Math.min((phase.percent / phaseAxisMax) * 100, 100)}%` }]} />
                      </View>
                    </View>
                  ))}
                  <View style={styles.axis}>
                    {AXIS_FRACTIONS.map((fraction) => (
                      <Text key={fraction} style={styles.axisText}>{`${Math.round(phaseAxisMax * fraction)}%`}</Text>
                    ))}
                  </View>
                  <Text style={styles.axisTitle}>{t('site.estimate.result.shareOfCost')}</Text>
                </Card>
              ) : null}

              <Card title={t('site.estimate.result.summary')}>
                {summaryRows.map(([label, value]) => (
                  <View key={label} style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>{label}</Text>
                    <Text style={styles.summaryValue}>{value}</Text>
                  </View>
                ))}
                <Text style={styles.disclaimer}>
                  {[result.disclaimer, t('site.estimate.result.gstNote')].filter(Boolean).join(' ')}
                </Text>
              </Card>

              {message ? <Text style={styles.message}>{message}</Text> : null}
              <View style={styles.actions}>
                <PrimaryButton label={t('site.estimate.share')} onPress={share} icon={<Share2 size={16} color="#ffffff" />} style={styles.grow} />
                <GhostButton label={t('site.estimate.reset')} onPress={resetAll} icon={<RotateCcw size={15} color="#1a5038" />} />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = createStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.paper },
  header: { backgroundColor: '#134127', paddingBottom: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 7 },
  back: { padding: 7 },
  headerTitle: { flex: 1, fontSize: 18, letterSpacing: -0.4, fontFamily: 'Manrope_800ExtraBold', color: '#ffffff' },
  content: { padding: 20, width: '100%', maxWidth: 640, alignSelf: 'center' },
  sub: { marginTop: 10.5, fontSize: 14, lineHeight: 21, fontFamily: 'Inter_400Regular', color: c.textSecondary },
  card: { marginTop: 18, borderRadius: 21, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 17.5 },
  cardHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontSize: 17, fontFamily: 'Manrope_800ExtraBold', color: c.text },
  note: { marginTop: 4, fontSize: 11.5, lineHeight: 16, fontFamily: 'Inter_500Medium', color: c.textFaint },
  steps: { marginBottom: 16, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: 1, borderColor: c.border, paddingBottom: 14 },
  stepDots: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepDot: { height: 28, width: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: c.muted },
  stepDotOn: { backgroundColor: '#1a5038' },
  stepDotText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: c.textFaint },
  stepDotTextOn: { color: '#ffffff' },
  stepName: { marginLeft: 2, fontSize: 14, fontFamily: 'Inter_700Bold', color: c.text },
  stepCount: { fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase', fontFamily: 'Inter_700Bold', color: c.textFaint },
  label: { marginBottom: 5.25, fontSize: 13, fontFamily: 'Inter_600SemiBold', color: c.textSecondary },
  hint: { marginTop: -6, marginBottom: 12, fontSize: 11.5, lineHeight: 16, fontFamily: 'Inter_400Regular', color: c.textFaint },
  choice: { marginBottom: 14, flexDirection: 'row', gap: 4, borderRadius: 14, backgroundColor: c.muted, padding: 3.5 },
  choiceItem: { flex: 1, alignItems: 'center', borderRadius: 10.5, paddingVertical: 8.75 },
  choiceItemOn: { backgroundColor: c.card },
  choiceText: { fontSize: 13, fontFamily: 'Inter_500Medium', color: c.textMuted },
  choiceTextOn: { fontFamily: 'Inter_700Bold', color: c.brandTextStrong },
  locationNote: { marginTop: 8, fontSize: 12, lineHeight: 17, fontFamily: 'Inter_600SemiBold', color: c.textFaint },
  locationWarning: { color: '#b45309' },
  message: { marginTop: 14, borderRadius: 12, backgroundColor: '#fef3cd', paddingHorizontal: 14, paddingVertical: 11, fontSize: 13.5, lineHeight: 19, fontFamily: 'Inter_700Bold', color: '#856404', overflow: 'hidden' },
  actions: { marginTop: 18, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  total: { marginTop: 18, borderRadius: 21, backgroundColor: '#134127', padding: 21 },
  totalLabel: { fontSize: 11.5, letterSpacing: 0.5, textTransform: 'uppercase', fontFamily: 'Inter_700Bold', color: '#b9d8c5' },
  totalValue: { marginTop: 8, fontSize: 34, letterSpacing: -1, fontFamily: 'Manrope_800ExtraBold', color: '#ffffff' },
  totalRange: { marginTop: 6, fontSize: 12, fontFamily: 'Inter_600SemiBold', color: '#b9d8c5' },
  totalRate: { marginTop: 18, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)', paddingTop: 14 },
  rateValue: { marginTop: 4, fontSize: 24, fontFamily: 'Manrope_800ExtraBold', color: '#ffffff' },
  donutWrap: { marginVertical: 16, alignItems: 'center' },
  legendRow: { marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendDot: { height: 10, width: 10, borderRadius: 5 },
  legendLabel: { flex: 1, fontSize: 13.5, fontFamily: 'Inter_500Medium', color: c.textMuted },
  legendAmount: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text },
  legendPercent: { width: 42, textAlign: 'right', fontSize: 12, fontFamily: 'Inter_700Bold', color: c.textFaint },
  durationPill: { borderRadius: 9999, backgroundColor: c.muted, paddingHorizontal: 12, paddingVertical: 4 },
  durationText: { fontSize: 11, fontFamily: 'Inter_700Bold', color: c.brandTextStrong },
  phase: { marginTop: 12 },
  phaseTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  phaseName: { flex: 1, fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text },
  phaseAmount: { fontSize: 13, fontFamily: 'Inter_700Bold', color: c.text },
  phasePercent: { width: 46, textAlign: 'right', fontSize: 12, fontFamily: 'Inter_700Bold', color: c.textFaint },
  track: { height: 22, overflow: 'hidden', borderRadius: 8, backgroundColor: c.muted },
  gridline: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.7)' },
  bar: { position: 'absolute', top: 0, bottom: 0, left: 0, borderTopRightRadius: 8, borderBottomRightRadius: 8, backgroundColor: '#1a7a4c' },
  axis: { marginTop: 8, flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { fontSize: 10, fontFamily: 'Inter_700Bold', color: c.textFaint },
  axisTitle: { marginTop: 6, textAlign: 'center', fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase', fontFamily: 'Inter_700Bold', color: c.textFaint },
  summaryRow: { marginTop: 10, flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  summaryLabel: { flexShrink: 1, fontSize: 13.5, fontFamily: 'Inter_400Regular', color: c.textMuted },
  summaryValue: { textAlign: 'right', fontSize: 13.5, fontFamily: 'Inter_700Bold', color: c.text },
  disclaimer: { marginTop: 16, borderRadius: 12, backgroundColor: c.muted, padding: 12, fontSize: 12, lineHeight: 19, fontFamily: 'Inter_400Regular', color: c.textMuted, overflow: 'hidden' },
}))
