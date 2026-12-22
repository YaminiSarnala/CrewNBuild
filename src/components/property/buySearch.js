// The Buy search: its options, which filters apply to which property type, the
// query the server is asked, and the chips that show what is chosen. The values
// and API parameters are the live web's (BuilderTeamSections), so a search here
// finds what the web finds; only the screens are the phone's own.
//
// The Rent search is the same search with listing_type=RENT: its prices are
// monthly rents, it has no possession filter and adds its own (deposit range,
// available by, preferred tenants, no brokerage).
import { availableOnText } from './rentalTerms'

export const PROPERTY_TYPES = ['HOUSE', 'INDEPENDENT_HOUSE', 'VILLA', 'APARTMENT', 'PLOT', 'COMMERCIAL']
export const BHK_OPTIONS = ['1', '2', '3', '4', '4+']
// Rupees; null = no limit. (Web price stops: 10L … 10Cr.)
export const PRICE_STOPS = [1000000, 2000000, 3000000, 4000000, 5000000, 7500000, 10000000, 15000000, 20000000, 30000000, 50000000, 100000000]
// Square feet. (Web area stops: 500 … 10,000.)
export const AREA_STOPS = [500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000]
export const POSSESSION = ['READY_TO_MOVE', 'UNDER_CONSTRUCTION']
export const BATHROOMS = ['1', '2', '3', '4']
export const FURNISHING = ['UNFURNISHED', 'SEMI_FURNISHED', 'FULLY_FURNISHED']
export const FACING = ['EAST', 'WEST', 'NORTH', 'SOUTH', 'NORTH_EAST', 'NORTH_WEST', 'SOUTH_EAST', 'SOUTH_WEST']
export const FLOORS = ['GROUND', '1-5', '6-10', '11-20', '21+']
export const AMENITIES = [
  'SWIMMING_POOL', 'GYM', 'CLUBHOUSE', 'CHILDREN_PLAY_AREA', 'PARK', 'JOGGING_TRACK', 'INDOOR_GAMES', 'COMMUNITY_HALL',
  'CCTV', 'INTERCOM', 'FIRE_SAFETY', 'RAINWATER_HARVESTING', 'SOLAR_POWER', 'VISITOR_PARKING', 'GAS_PIPELINE',
  'PRIVATE_GARDEN', 'PRIVATE_POOL', 'SERVANT_ROOM', 'TERRACE',
]
export const SELLERS = ['OWNER', 'BUILDER']
export const SORTS = [
  { id: 'newest', labelKey: 'property.buy.sort.newest' },
  { id: 'price_asc', labelKey: 'property.buy.sort.priceAsc' },
  { id: 'price_desc', labelKey: 'property.buy.sort.priceDesc' },
]
export const MAX_LOCALITIES = 3

export const FACING_KEYS = {
  EAST: 'ui.owner.facingEast', WEST: 'ui.owner.facingWest', NORTH: 'ui.owner.facingNorth', SOUTH: 'ui.owner.facingSouth',
  NORTH_EAST: 'ui.owner.facingNorthEast', NORTH_WEST: 'ui.owner.facingNorthWest', SOUTH_EAST: 'ui.owner.facingSouthEast', SOUTH_WEST: 'ui.owner.facingSouthWest',
}

/** The filters with nothing chosen. */
export const emptyFilters = () => ({
  propertyType: '', bhk: [], minPrice: null, maxPrice: null, minArea: null, maxArea: null, possession: '',
  bathrooms: '', parking: false, furnishing: '', facing: '', floors: [], amenities: [], seller: '',
  // The Rent search's own (always empty on the Buy search).
  minDeposit: null, maxDeposit: null, availableBy: '', tenants: [], noBrokerage: false,
})

/**
 * Which filters a property type has (web: PLOT has no rooms or built-up area;
 * floor / amenities per type). `rental`: the Rent search (no possession; its own).
 */
export function visibleFilters(type, rental = false) {
  const plot = type === 'PLOT'
  return {
    bhk: !plot, area: !plot, bathrooms: !plot, parking: !plot, possession: !plot && !rental, furnishing: !plot,
    floors: !type || type === 'APARTMENT',
    amenities: !type || type === 'APARTMENT' || type === 'VILLA',
    rent: rental,
  }
}

/** Drop the filters the chosen type does not have (so a hidden filter never narrows the search). */
export function cleanFilters(filters, rental = false) {
  const show = visibleFilters(filters.propertyType, rental)
  const next = { ...emptyFilters(), ...filters }
  if (!show.rent) {
    next.minDeposit = null
    next.maxDeposit = null
    next.availableBy = ''
    next.tenants = []
    next.noBrokerage = false
  }
  if (!show.bhk) next.bhk = []
  if (!show.area) { next.minArea = null; next.maxArea = null }
  if (!show.bathrooms) next.bathrooms = ''
  if (!show.parking) next.parking = false
  if (!show.possession) next.possession = ''
  if (!show.furnishing) next.furnishing = ''
  if (!show.floors) next.floors = []
  if (!show.amenities) next.amenities = []
  return next
}

/** How many filters are chosen (the Filters badge). */
export function countFilters(filters) {
  const f = filters
  return [
    f.propertyType, f.bhk.length, f.minPrice != null || f.maxPrice != null, f.minArea != null || f.maxArea != null,
    f.possession, f.bathrooms, f.parking, f.furnishing, f.facing, f.floors.length, f.amenities.length, f.seller,
    f.minDeposit != null || f.maxDeposit != null, f.availableBy, f.tenants?.length, f.noBrokerage,
  ].filter(Boolean).length
}

/**
 * The query for GET /property-listings/search (arrays are sent as repeated keys).
 * `area` (Search this area on the map: { north, south, east, west }) replaces the
 * city and localities while it is set; the filters and sort still apply.
 */
export function searchParams({ city, localities, filters, sort, area, listingType = 'SALE' }, page = 1) {
  const rental = listingType === 'RENT'
  const f = cleanFilters(filters, rental)
  const edge = (value) => Math.round(Number(value) * 1e5) / 1e5
  const params = {
    city: !area && city ? city : undefined,
    localities: !area && localities.length ? localities.map((place) => `${place.name}|${place.pincode || ''}`) : undefined,
    north: area ? edge(area.north) : undefined,
    south: area ? edge(area.south) : undefined,
    east: area ? edge(area.east) : undefined,
    west: area ? edge(area.west) : undefined,
    property_type: f.propertyType || undefined,
    bhk: f.bhk.length ? f.bhk : undefined,
    min_price: f.minPrice ?? undefined,
    max_price: f.maxPrice ?? undefined,
    min_area: f.minArea ?? undefined,
    max_area: f.maxArea ?? undefined,
    possession: f.possession || undefined,
    bathrooms: f.bathrooms || undefined,
    parking: f.parking ? 'true' : undefined,
    furnishing: f.furnishing || undefined,
    facing: f.facing || undefined,
    floor: f.floors.length ? f.floors : undefined,
    amenities: f.amenities.length ? f.amenities : undefined,
    seller: f.seller || undefined,
    // The Rent search (the API's default is for sale, so the Buy query is as before).
    listing_type: rental ? 'RENT' : undefined,
    min_deposit: rental ? f.minDeposit ?? undefined : undefined,
    max_deposit: rental ? f.maxDeposit ?? undefined : undefined,
    available_by: rental && f.availableBy ? f.availableBy : undefined,
    tenant: rental && f.tenants.length ? f.tenants : undefined,
    no_brokerage: rental && f.noBrokerage ? 'true' : undefined,
    sort: sort && sort !== 'newest' ? sort : undefined,
    page: page > 1 ? page : undefined,
  }
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined))
}

/** "₹50 L", "₹1.5 Cr" — the short rupee form the filters use. */
export function compactRupees(value) {
  const n = Number(value) || 0
  const trim = (x) => String(Number(x.toFixed(2)))
  if (n >= 10000000) return `₹${trim(n / 10000000)} Cr`
  if (n >= 100000) return `₹${trim(n / 100000)} L`
  return `₹${n.toLocaleString('en-IN')}`
}
export const sqft = (value) => `${Number(value).toLocaleString('en-IN')} sq ft`

export const floorLabel = (t, floor) => {
  if (floor === 'GROUND') return t('property.floor.ground')
  if (floor === '21+') return t('property.buy.floorAbove', { floor: 21 })
  const [from, to] = floor.split('-')
  return t('property.buy.floorBand', { from, to })
}
export const bhkLabel = (t, bhk) => (bhk === '4+' ? t('property.buy.bhkMore') : `${bhk} ${t('property.buy.bhk')}`)

const range = (min, max, format, t) => {
  if (min != null && max != null) return `${format(min)} – ${format(max)}`
  if (min != null) return t('property.buy.atLeast', { value: format(min) })
  return t('property.buy.atMost', { value: format(max) })
}

/**
 * The chosen filters as removable chips: [{ key, label, remove(filters) -> filters }].
 * `typeLabel(code)` names a property type.
 */
export function filterChips(filters, t, typeLabel, rental = false) {
  const f = cleanFilters(filters, rental)
  const chips = []
  const add = (key, label, patch) => chips.push({ key, label, remove: (current) => ({ ...current, ...patch(current) }) })
  if (f.propertyType) add('type', typeLabel(f.propertyType), () => ({ propertyType: '' }))
  f.bhk.forEach((bhk) => add(`bhk-${bhk}`, bhkLabel(t, bhk), (c) => ({ bhk: c.bhk.filter((x) => x !== bhk) })))
  if (f.minPrice != null || f.maxPrice != null) {
    const text = range(f.minPrice, f.maxPrice, compactRupees, t)
    add('price', rental ? t('property.rent.perMonth', { amount: text }) : text, () => ({ minPrice: null, maxPrice: null }))
  }
  if (f.minArea != null || f.maxArea != null) add('area', range(f.minArea, f.maxArea, sqft, t), () => ({ minArea: null, maxArea: null }))
  if (f.possession) add('possession', t(`property.possession.${f.possession}`), () => ({ possession: '' }))
  if (f.bathrooms) add('bath', t('property.buy.bathroomsAtLeast', { count: f.bathrooms }), () => ({ bathrooms: '' }))
  if (f.parking) add('parking', t('property.buy.withParking'), () => ({ parking: false }))
  if (f.furnishing) add('furnishing', t(`property.furnishing.${f.furnishing}`), () => ({ furnishing: '' }))
  if (f.facing) add('facing', t(FACING_KEYS[f.facing]), () => ({ facing: '' }))
  f.floors.forEach((floor) => add(`floor-${floor}`, floorLabel(t, floor), (c) => ({ floors: c.floors.filter((x) => x !== floor) })))
  f.amenities.forEach((amenity) => add(`amenity-${amenity}`, t(`property.amenity.${amenity}`), (c) => ({ amenities: c.amenities.filter((x) => x !== amenity) })))
  if (f.minDeposit != null || f.maxDeposit != null) {
    add('deposit', `${t('property.field.security_deposit_amount')}: ${range(f.minDeposit, f.maxDeposit, compactRupees, t)}`, () => ({ minDeposit: null, maxDeposit: null }))
  }
  if (f.availableBy) add('avail', t('property.rent.availableBy', { date: availableOnText(f.availableBy) }), () => ({ availableBy: '' }))
  f.tenants.forEach((code) => add(`tenant-${code}`, t(`property.tenant.${code}`), (c) => ({ tenants: c.tenants.filter((x) => x !== code) })))
  if (f.noBrokerage) add('nobroker', t('property.brokerage.NONE'), () => ({ noBrokerage: false }))
  if (f.seller) add('seller', t('property.buy.postedByRole', { role: t(`property.buy.seller.${f.seller}`) }), () => ({ seller: '' }))
  return chips
}

// ---------------------------------------------------------------- typed search text

/** Typed text as a Property ID (SE- or the old BY- + 9 letters/digits, or the 9 alone with both), else ''. */
export function typedPropertyId(raw) {
  const text = String(raw || '').trim().toUpperCase()
  const match = /^(?:(SE|BY)-)?([0-9A-Z]{9})$/.exec(text)
  if (!match) return ''
  return match[1] || (/\d/.test(match[2]) && /[A-Z]/.test(match[2])) ? text : ''
}

/** An Indian PIN code: six digits, not starting with 0. */
export const isPinCode = (text) => /^[1-9]\d{5}$/.test(String(text || ''))
