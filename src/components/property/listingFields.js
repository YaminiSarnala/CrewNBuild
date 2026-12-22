// The Sell form's rules, copied from the live web (propertyApi ot / at / rt and
// BuilderTeamSections $a / eo / io): which fields each property type has, the
// option lists, how a listing loads into the form and the exact payload saved.
// Only the screens differ on the phone; what is stored is the web's.
import { floorCountFor } from '../../utils/floorOptions'
import { RENTAL_DECIMAL_FIELDS, RENTAL_FIELDS, RENTAL_INTEGER_FIELDS } from './rentalTerms'

// ---------------------------------------------------------------- option lists (web We … et)
export const APPROVAL = ['YES', 'NO', 'NOT_APPLICABLE']
export const PARKING_TYPES = ['COVERED', 'OPEN', 'STILT', 'BASEMENT', 'MECHANICAL']
export const POWER_BACKUP = ['NONE', 'PARTIAL', 'FULL']
export const BACKUP_TYPES = ['GENERATOR', 'INVERTER', 'DG_SET']
export const WATER_SUPPLY = ['MUNICIPAL', 'BOREWELL', 'MUNICIPAL_AND_BOREWELL', 'TANKER', 'NONE']
export const DRAINAGE = ['UNDERGROUND', 'SEPTIC_TANK', 'OPEN', 'NONE']
export const MAINTENANCE_PERIODS = ['MONTHLY', 'QUARTERLY', 'YEARLY']
export const POSSESSION_STATUS = ['READY_TO_MOVE', 'UNDER_CONSTRUCTION']
export const LENGTH_UNITS = ['FT', 'M']
export const ALL_AMENITIES = [
  'SWIMMING_POOL', 'GYM', 'CLUBHOUSE', 'CHILDREN_PLAY_AREA', 'PARK', 'JOGGING_TRACK', 'INDOOR_GAMES', 'COMMUNITY_HALL',
  'CCTV', 'INTERCOM', 'FIRE_SAFETY', 'RAINWATER_HARVESTING', 'SOLAR_POWER', 'VISITOR_PARKING', 'GAS_PIPELINE',
  'PRIVATE_GARDEN', 'PRIVATE_POOL', 'SERVANT_ROOM', 'TERRACE',
]
const VILLA_AMENITIES = [
  'PRIVATE_GARDEN', 'PRIVATE_POOL', 'SERVANT_ROOM', 'TERRACE', 'CLUBHOUSE', 'SWIMMING_POOL', 'GYM', 'CHILDREN_PLAY_AREA',
  'PARK', 'CCTV', 'RAINWATER_HARVESTING', 'SOLAR_POWER', 'GAS_PIPELINE',
]
/** The amenities offered for a type (web st). */
export const amenitiesFor = (type) => (type === 'VILLA' ? VILLA_AMENITIES : ALL_AMENITIES)

// ---------------------------------------------------------------- which fields a type has (web tt, rt, at, ot)
const GROUP = { PLOT: 'plot', HOUSE: 'house', INDEPENDENT_HOUSE: 'house', VILLA: 'house', APARTMENT: 'apartment', COMMERCIAL: 'commercial' }
const groupOf = (type) => GROUP[type] || 'commercial'
const BASE = {
  plot: ['land_area'],
  house: ['bedrooms', 'bathrooms', 'built_up_area', 'carpet_area', 'land_area', 'floor_type', 'age_years', 'furnishing'],
  apartment: ['bedrooms', 'bathrooms', 'built_up_area', 'carpet_area', 'age_years', 'furnishing'],
  commercial: ['bedrooms', 'bathrooms', 'built_up_area', 'carpet_area', 'land_area', 'floor_type', 'age_years', 'furnishing'],
}
const ROAD = ['road_width', 'road_width_unit']
// RERA, HMDA and GHMC (migration 0022): the seller's own statements.
const APPROVALS = ['rera_status', 'rera_number', 'rera_document_url', 'hmda_status', 'hmda_number', 'hmda_document_url',
  'ghmc_status', 'ghmc_number', 'ghmc_document_url']
const UTILITIES = ['water_supply', 'electricity_available', 'drainage']
const PARKING = ['parking_available', 'covered_parking', 'open_parking', 'parking_type']
const POWER = ['power_backup', 'backup_type']
const LIFT = ['lift_available', 'lift_count']
const MAINTENANCE = ['maintenance_amount', 'maintenance_period']
const EXTRA = {
  plot: ['plot_number', 'plot_length', 'plot_width', 'plot_dimension_unit', ...ROAD, 'is_corner', 'has_boundary_wall', ...APPROVALS, ...UTILITIES],
  house: ['kitchens', 'total_floors', 'basement_levels', ...PARKING, ...ROAD, ...APPROVALS, 'uds_area', 'uds_details', ...POWER, ...UTILITIES, 'is_gated', 'has_security', 'possession_status'],
  apartment: [
    'apartment_name', 'unit_number', 'total_floors', 'basement_levels', 'unit_floor', 'balconies', 'kitchens', 'super_built_up_area',
    'uds_area', 'uds_details', ...PARKING, ...LIFT, ...POWER, ...ROAD, ...APPROVALS, ...UTILITIES, 'is_gated', 'has_security',
    ...MAINTENANCE, 'possession_status', 'amenities',
  ],
  commercial: ['total_floors', 'basement_levels', 'super_built_up_area', ...PARKING, ...LIFT, ...POWER, ...ROAD, ...APPROVALS, ...UTILITIES, ...MAINTENANCE, 'possession_status'],
}

/** The set of fields a listing of `type` with these `details` has (web ot). */
export function fieldsFor(type, details = {}) {
  const fields = new Set([...BASE[groupOf(type)], ...EXTRA[groupOf(type)], 'area_unit'])
  if (type === 'VILLA') {
    fields.add('amenities')
    MAINTENANCE.forEach((field) => fields.add(field))
  }
  const needs = {
    rera_number: details.rera_status === 'YES',
    rera_document_url: details.rera_status === 'YES',
    hmda_number: details.hmda_status === 'YES',
    hmda_document_url: details.hmda_status === 'YES',
    ghmc_number: details.ghmc_status === 'YES',
    ghmc_document_url: details.ghmc_status === 'YES',
    covered_parking: details.parking_available === true,
    open_parking: details.parking_available === true,
    parking_type: details.parking_available === true,
    lift_count: details.lift_available === true,
    backup_type: details.power_backup === 'PARTIAL' || details.power_backup === 'FULL',
  }
  for (const [field, shown] of Object.entries(needs)) if (!shown) fields.delete(field)
  // A listing for rent: its terms, and the maintenance a tenant pays (any type but
  // a plot); possession is a buyer's question, so a rental does not ask it.
  if (String(details.listing_type || '').toUpperCase() === 'RENT') {
    fields.delete('possession_status')
    if (groupOf(type) !== 'plot') MAINTENANCE.forEach((field) => fields.add(field))
    for (const field of RENTAL_FIELDS) fields.add(field)
    if (details.brokerage_type !== 'FIXED') fields.delete('brokerage_amount')
    if (details.brokerage_type !== 'MONTHS_OF_RENT') fields.delete('brokerage_months')
  }
  return fields
}

// ---------------------------------------------------------------- field kinds (web ct, lt, ut, dt, ft, pt, mt)
export const TEXT_FIELDS = ['apartment_name', 'unit_number', 'uds_details', 'plot_number', 'rera_number', 'hmda_number', 'ghmc_number']
const ENUM_FIELDS = ['area_unit', 'road_width_unit', 'plot_dimension_unit', 'rera_status', 'hmda_status', 'ghmc_status', 'parking_type', 'power_backup', 'backup_type', 'water_supply', 'drainage', 'maintenance_period', 'possession_status']
const INT_FIELDS = ['total_floors', 'basement_levels', 'unit_floor', 'balconies', 'kitchens', 'covered_parking', 'open_parking', 'lift_count']
const DECIMAL_FIELDS = ['road_width', 'plot_length', 'plot_width', 'maintenance_amount']
export const BOOL_FIELDS = ['is_corner', 'has_boundary_wall', 'parking_available', 'lift_available', 'electricity_available', 'is_gated', 'has_security']
const DOC_FIELDS = ['rera_document_url', 'hmda_document_url', 'ghmc_document_url']
/** Areas shown in the chosen unit and stored in sq ft. */
export const AREA_FIELDS = ['land_area', 'built_up_area', 'carpet_area', 'super_built_up_area', 'uds_area']
const EXTRA_AREAS = ['super_built_up_area', 'uds_area']

// ---------------------------------------------------------------- area units (web AreaUnitSelect)
export const SQFT = 'sqft'
export const SQYD = 'sqyd'
const round2 = (n) => Math.round(n * 100) / 100
/** A value typed in `unit` → sq ft (1 sq yd = 9 sq ft). */
export function toSqft(value, unit) {
  if (value === '' || value == null) return 0
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return unit === SQYD ? round2(n * 9) : n
}
/** A stored sq ft value → `unit`. */
export function fromSqft(value, unit) {
  if (value === '' || value == null) return 0
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return unit === SQYD ? round2(n / 9) : n
}

// ---------------------------------------------------------------- loading a listing into the form (web $a, eo)
const asText = (value) => (value == null ? '' : String(value))

/** The extra fields as form values (strings; booleans true/false/null; amenities []). */
export function extraFormValues(listing = {}) {
  const values = {}
  for (const field of [...TEXT_FIELDS, ...ENUM_FIELDS, ...INT_FIELDS, ...DECIMAL_FIELDS, ...DOC_FIELDS, ...EXTRA_AREAS]) values[field] = asText(listing[field])
  for (const field of BOOL_FIELDS) values[field] = typeof listing[field] === 'boolean' ? listing[field] : null
  values.amenities = Array.isArray(listing.amenities) ? listing.amenities : []
  values.area_unit = listing.area_unit === SQYD ? SQYD : SQFT
  return { ...values, ...rentalFormValues(listing) }
}

/** A rental's terms as form values; empty for a listing for sale. */
export function rentalFormValues(listing = {}) {
  const values = {}
  for (const field of RENTAL_FIELDS) values[field] = asText(listing[field])
  values.is_maintenance_included = typeof listing.is_maintenance_included === 'boolean' ? listing.is_maintenance_included : null
  values.preferred_tenants = Array.isArray(listing.preferred_tenants) ? listing.preferred_tenants : []
  return values
}

/** Every area field converted from one unit to another (the same land, other numbers). */
export function convertAreas(values, from, to) {
  if (from === to) return values
  const next = { ...values }
  for (const field of AREA_FIELDS) {
    if (Number(next[field]) > 0) next[field] = String(fromSqft(toSqft(next[field], from), to))
  }
  return next
}

// ---------------------------------------------------------------- the payload (web io)
const number0 = (value) => (value === '' || value == null ? 0 : Number(value))
const numberOrNull = (value) => (value === '' || value == null ? null : Number(value))
const textOrNull = (value) => String(value ?? '').trim() || null

/**
 * Exactly the fields the backend schema takes for this type, as the web sends
 * them. `details` holds every form value (areas typed in details.area_unit).
 */
export function listingPayload(details, { defaultCountry = 'India', coverImageUrl = '', videoUrl = '' } = {}) {
  const fields = fieldsFor(details.property_type, details)
  const unit = details.area_unit === SQYD ? SQYD : SQFT
  const payload = {
    title: details.title.trim(),
    description: details.description.trim(),
    property_type: details.property_type,
    listing_type: details.listing_type,
    address: details.address.trim(),
    pincode: details.pincode.trim(),
    country: details.country || defaultCountry || 'India',
    state: details.state?.trim() || null,
    city: details.city?.trim() || null,
    price: number0(details.price),
    is_negotiable: Boolean(details.is_negotiable),
    facing: details.facing || null,
    source_project_id: details.source_project_id || null,
    cover_image_url: coverImageUrl || null,
    video_url: videoUrl || null,
  }
  for (const field of ['carpet_area', 'built_up_area', 'land_area', 'bedrooms', 'bathrooms', 'age_years']) {
    if (!fields.has(field)) continue
    payload[field] = AREA_FIELDS.includes(field) ? toSqft(details[field], unit) : number0(details[field])
  }
  if (fields.has('furnishing')) payload.furnishing = details.furnishing || null
  if (fields.has('floor_type')) {
    payload.floor_type = details.floor_type || null
    payload.floors = floorCountFor(payload.country, details.floor_type, number0(details.floors) || 1)
  }
  for (const field of [...TEXT_FIELDS, ...ENUM_FIELDS, ...INT_FIELDS, ...DECIMAL_FIELDS, ...BOOL_FIELDS, ...DOC_FIELDS, ...EXTRA_AREAS, 'amenities']) {
    if (!fields.has(field)) continue
    if (TEXT_FIELDS.includes(field) || ENUM_FIELDS.includes(field) || DOC_FIELDS.includes(field)) payload[field] = textOrNull(details[field])
    else if (BOOL_FIELDS.includes(field)) payload[field] = typeof details[field] === 'boolean' ? details[field] : null
    else if (field === 'amenities') payload.amenities = details.amenities?.length ? details.amenities : null
    else if (EXTRA_AREAS.includes(field)) payload[field] = details[field] === '' || details[field] == null ? null : toSqft(details[field], unit)
    else payload[field] = numberOrNull(details[field])
  }
  if (fields.has('area_unit')) payload.area_unit = unit
  // A rental's terms, only for a listing for rent (a sale sends none; the server
  // clears a rental's when it becomes one for sale). Brokerage goes as a whole.
  for (const field of RENTAL_FIELDS) {
    if (!fields.has(field)) continue
    if (RENTAL_DECIMAL_FIELDS.includes(field) || RENTAL_INTEGER_FIELDS.includes(field)) payload[field] = numberOrNull(details[field])
    else if (field === 'is_maintenance_included') payload[field] = typeof details[field] === 'boolean' ? details[field] : null
    else if (field === 'preferred_tenants') payload[field] = details[field]?.length ? details[field] : null
    else payload[field] = textOrNull(details[field])
  }
  if (fields.has('brokerage_type')) {
    if (!fields.has('brokerage_amount')) payload.brokerage_amount = null
    if (!fields.has('brokerage_months')) payload.brokerage_months = null
  }
  return payload
}

// ---------------------------------------------------------------- floors (web vt, yt, bt, xt, B, V)
/** "Ground only (G)" / "Ground + N (G+N)" for a building of `count` floors. */
export const totalFloorsLabel = (t, count) => (Number(count) - 1 <= 0 ? t('property.floor.groundOnly') : t('property.floor.groundPlus', { count: Number(count) - 1 }))
/** "Basement N" / "Ground floor" / "Floor N". */
export const unitFloorLabel = (t, floor) => {
  const n = Number(floor)
  if (n < 0) return t('property.floor.basement', { count: -n })
  if (n === 0) return t('property.floor.ground')
  return t('property.floor.number', { count: n })
}
export const TOTAL_FLOOR_CHOICES = Array.from({ length: 200 }, (_, index) => index + 1)
export const BASEMENT_CHOICES = Array.from({ length: 11 }, (_, index) => index)
/** The flat's possible floors: from the lowest basement to the top floor. */
export function unitFloorChoices(totalFloors, basements, current) {
  const top = Number(totalFloors) || 26
  const low = Number(basements) || 0
  const list = []
  for (let floor = -low; floor <= top - 1; floor += 1) list.push(floor)
  const chosen = current === '' || current == null ? null : Number(current)
  if (chosen !== null && !list.includes(chosen)) list.push(chosen)
  return list.sort((a, b) => a - b)
}
/** Whether the flat's floor is inside the building (web xt). */
export function unitFloorValid(floor, totalFloors, basements) {
  if (floor === '' || floor == null) return true
  const n = Number(floor)
  return n >= -(Number(basements) || 0) && n <= (Number(totalFloors) || 200) - 1
}
