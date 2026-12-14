// What the property page shows about a listing: its key specs, its full details
// (only the fields its property type has, nothing empty), amenities and the
// seller's approval statements. Labels only; the screen draws them.
import {
  ArrowDownToLine, ArrowUpDown, Bath, BatteryCharging, BedDouble, Building, CalendarCheck, CalendarClock, Car, Compass,
  CornerUpRight, DoorOpen, Droplets, Fence, Grid2x2, Hash, Home, Info, Layers, Lock, Maximize2, Milestone, Plug, Ruler,
  ShieldCheck, Sofa, UtensilsCrossed, Wallet, Waves,
} from 'lucide-react-native'
import { SQYD, fieldsFor, fromSqft, totalFloorsLabel, unitFloorLabel } from './listingFields'
import { codeLabel, facingLabel, listingBedrooms } from './propertyListingParts'
import { formatMoney } from '../../utils/countryConfig'
import { formatNumber } from '../../utils/formatters'

export const APPROVAL_BODIES = ['rera', 'hmda', 'ghmc']

const filled = (value) => value !== null && value !== undefined && value !== ''
const yesNo = (t, value) => (value === true ? t('dash.common.yes') : value === false ? t('dash.common.no') : '')

/** An area in the seller's unit: "1,200 sq ft", or "133.33 Yards (1,200 sq ft)". */
export function areaText(listing, value, t) {
  if (!(Number(value) > 0)) return ''
  const sqft = `${formatNumber(value)} ${t('property.sqft')}`
  if (listing.area_unit !== SQYD) return sqft
  return `${formatNumber(fromSqft(value, SQYD))} ${t('property.areaUnitShort.sqyd')} (${sqft})`
}

/** Price per square foot, from the area a buyer compares by (built-up, else carpet, else land). */
export function pricePerSqft(listing) {
  const area = [listing.built_up_area, listing.carpet_area, listing.land_area].map(Number).find((value) => value > 0)
  const price = Number(listing.price)
  if (!area || !(price > 0)) return ''
  return formatMoney(Math.round(price / area), listing.country)
}

/** The few specs shown as tiles under the title. */
export function keySpecs(listing, t, td) {
  const shows = fieldsFor(listing.property_type, listing)
  const area = (value) => areaText(listing, value, t)
  return [
    shows.has('bedrooms') && listingBedrooms(listing) > 0 && { key: 'bed', Icon: BedDouble, label: t('property.bedrooms'), value: String(listingBedrooms(listing)) },
    shows.has('bathrooms') && Number(listing.bathrooms) > 0 && { key: 'bath', Icon: Bath, label: t('property.bathrooms'), value: String(listing.bathrooms) },
    shows.has('built_up_area') && area(listing.built_up_area) && { key: 'built', Icon: Maximize2, label: t('property.builtUpArea'), value: area(listing.built_up_area) },
    shows.has('carpet_area') && area(listing.carpet_area) && { key: 'carpet', Icon: Maximize2, label: t('property.carpetArea'), value: area(listing.carpet_area) },
    shows.has('land_area') && area(listing.land_area) && {
      key: 'land', Icon: Maximize2, label: listing.property_type === 'PLOT' ? t('property.field.plot_area') : t('property.landArea'), value: area(listing.land_area),
    },
    (shows.has('floor_type') || (listing.total_floors == null && listing.floor_type)) && Number(listing.floors) > 0 && { key: 'floors', Icon: Layers, label: t('property.floors'), value: String(listing.floors) },
    shows.has('furnishing') && listing.furnishing && { key: 'furnishing', Icon: Sofa, label: t('property.furnishing'), value: codeLabel(t, 'property.furnishing', listing.furnishing, td) },
    listing.facing && { key: 'facing', Icon: Compass, label: t('property.facing'), value: facingLabel(t, listing.facing, td) },
    shows.has('age_years') && Number(listing.age_years) > 0 && { key: 'age', Icon: CalendarClock, label: t('property.age'), value: String(listing.age_years) },
    { key: 'type', Icon: Home, label: t('property.type'), value: codeLabel(t, 'property.type', listing.property_type, td) || t('property.property') },
  ].filter(Boolean)
}

/** The listing's own details, in the order of the form, for the fields its type has. */
export function detailFacts(listing, t) {
  const shows = fieldsFor(listing.property_type, listing)
  const area = (value) => areaText(listing, value, t)
  const label = (prefix, value) => (value ? t(`${prefix}.${value}`) : '')
  const count = (value) => (Number(value) > 0 ? String(value) : '')
  const length = (value, unit) => (Number(value) > 0 ? `${formatNumber(value)}${unit ? ` ${t(`property.lengthUnit.${unit}`)}` : ''}` : '')
  const parking = listing.parking_available === true
    ? [
        t('dash.common.yes'),
        Number(listing.covered_parking) > 0 && t('property.parking.covered', { count: listing.covered_parking }),
        Number(listing.open_parking) > 0 && t('property.parking.open', { count: listing.open_parking }),
        label('property.parkingType', listing.parking_type),
      ].filter(Boolean).join(' · ')
    : yesNo(t, listing.parking_available)
  const lift = listing.lift_available === true
    ? [t('dash.common.yes'), Number(listing.lift_count) > 0 && t('property.lifts', { count: listing.lift_count })].filter(Boolean).join(' · ')
    : yesNo(t, listing.lift_available)
  const backup = [label('property.powerBackup', listing.power_backup), shows.has('backup_type') && label('property.backupType', listing.backup_type)].filter(Boolean).join(' · ')
  const maintenance = Number(listing.maintenance_amount) > 0
    ? [formatMoney(listing.maintenance_amount, listing.country), label('property.maintenancePeriod', listing.maintenance_period)].filter(Boolean).join(' · ')
    : ''
  const dimensions = Number(listing.plot_length) > 0 && Number(listing.plot_width) > 0
    ? t('property.dimensions', { length: formatNumber(listing.plot_length), width: formatNumber(listing.plot_width) })
      + (listing.plot_dimension_unit ? ` ${t(`property.lengthUnit.${listing.plot_dimension_unit}`)}` : '')
    : ''
  const facts = [
    ['apartment_name', Building, listing.apartment_name],
    ['unit_number', DoorOpen, listing.unit_number],
    ['total_floors', Building, filled(listing.total_floors) ? totalFloorsLabel(t, listing.total_floors) : ''],
    ['basement_levels', ArrowDownToLine, Number(listing.basement_levels) > 0 ? t('property.floor.basements', { count: listing.basement_levels }) : ''],
    ['unit_floor', Layers, filled(listing.unit_floor) ? unitFloorLabel(t, listing.unit_floor) : ''],
    ['balconies', Grid2x2, count(listing.balconies)],
    ['kitchens', UtensilsCrossed, count(listing.kitchens)],
    ['super_built_up_area', Maximize2, area(listing.super_built_up_area)],
    ['uds_area', Maximize2, area(listing.uds_area)],
    ['uds_details', Info, listing.uds_details],
    ['plot_number', Hash, listing.plot_number],
    ['plot_length', Ruler, dimensions, 'property.field.plot_dimensions'],
    ['road_width', Milestone, length(listing.road_width, listing.road_width_unit)],
    ['is_corner', CornerUpRight, yesNo(t, listing.is_corner)],
    ['has_boundary_wall', Fence, yesNo(t, listing.has_boundary_wall)],
    ['parking_available', Car, parking, 'property.field.parking'],
    ['lift_available', ArrowUpDown, lift, 'property.field.lift'],
    ['power_backup', BatteryCharging, backup],
    ['water_supply', Droplets, label('property.waterSupply', listing.water_supply)],
    ['electricity_available', Plug, yesNo(t, listing.electricity_available)],
    ['drainage', Waves, label('property.drainage', listing.drainage)],
    ['is_gated', Lock, yesNo(t, listing.is_gated)],
    ['has_security', ShieldCheck, yesNo(t, listing.has_security)],
    ['maintenance_amount', Wallet, maintenance, 'property.field.maintenance'],
    ['possession_status', CalendarCheck, label('property.possession', listing.possession_status)],
  ]
  return facts
    .filter(([field, , value]) => shows.has(field) && filled(value))
    .map(([field, Icon, value, labelKey]) => ({ key: field, Icon, label: t(labelKey || `property.field.${field}`), value: String(value) }))
}

export function amenitiesOf(listing) {
  const shows = fieldsFor(listing.property_type, listing)
  return shows.has('amenities') && Array.isArray(listing.amenities) ? listing.amenities : []
}

/** RERA / HMDA / GHMC lines the seller stated: [{ key, label, value }]. */
export function approvalsOf(listing, t) {
  const shows = fieldsFor(listing.property_type, listing)
  // GHMC belongs with RERA / HMDA: the same property types state them.
  if (!shows.has('rera_status')) return []
  return APPROVAL_BODIES
    .filter((body) => listing[`${body}_status`])
    .map((body) => ({
      key: body,
      label: t(`property.field.${body}_status`),
      value: [t(`property.approval.${listing[`${body}_status`]}`), listing[`${body}_status`] === 'YES' && listing[`${body}_number`]].filter(Boolean).join(' · '),
    }))
}
