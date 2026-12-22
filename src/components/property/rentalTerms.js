// Listings for rent (server migration 0023), the rules the web uses: a rental's
// `price` is its rent for one month (rent is monthly only), so every amount on
// screen says "/month"; its own terms are optional statements by the seller and
// only a rental has them. A listing for sale reads exactly as before.
import { BadgePercent, CalendarDays, Clock, Lock, Timer, Users, Wallet } from 'lucide-react-native'
import { formatMoney } from '../../utils/countryConfig'
import { formatNumber } from '../../utils/formatters'

export const LISTING_SALE = 'SALE'
export const LISTING_RENT = 'RENT'

// The server's lists and limits.
export const BROKERAGE_TYPES = ['NONE', 'FIXED', 'MONTHS_OF_RENT']
export const PREFERRED_TENANTS = ['FAMILY', 'BACHELORS', 'WORKING_PROFESSIONALS', 'STUDENTS', 'COMPANY_LEASE', 'ANY']
export const MAX_LEASE_MONTHS = 120
export const MAX_NOTICE_MONTHS = 12
export const MAX_BROKERAGE_MONTHS = 12
// The terms the form edits and sends, only for a rental.
export const RENTAL_FIELDS = ['security_deposit_amount', 'is_maintenance_included', 'available_on', 'lease_months',
  'lock_in_months', 'notice_months', 'brokerage_type', 'brokerage_amount', 'brokerage_months', 'preferred_tenants']
export const RENTAL_DECIMAL_FIELDS = ['security_deposit_amount', 'brokerage_amount', 'brokerage_months']
export const RENTAL_INTEGER_FIELDS = ['lease_months', 'lock_in_months', 'notice_months']

// The Rent search's steps, in rupees (no limit = nothing chosen).
export const RENT_STOPS = [5000, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000, 200000, 500000]
export const DEPOSIT_STOPS = [25000, 50000, 100000, 150000, 200000, 300000, 500000, 1000000]

/** Whether the listing is for rent. */
export const isRental = (listing) => String(listing?.listing_type || '').trim().toUpperCase() === LISTING_RENT

/** "₹7,50,00,000", or "₹25,000/month" for a rental. */
export function priceText(t, listing) {
  const amount = formatMoney(listing?.price, listing?.country)
  return isRental(listing) ? t('property.rent.perMonth', { amount }) : amount
}

/** A short map label: "₹85L", or "₹25K/mo" for a rental. */
export function compactPriceText(t, listing, value = listing?.price) {
  const n = Number(value) || 0
  const trim = (x) => String(Number(x.toFixed(2)))
  const short = n >= 10000000 ? `₹${trim(n / 10000000)}Cr` : n >= 100000 ? `₹${trim(n / 100000)}L` : n >= 1000 ? `₹${trim(n / 1000)}K` : `₹${n}`
  return isRental(listing) ? t('property.rent.perMonthShort', { amount: short }) : short
}

/** What the price is called: "Monthly rent" for a rental, "Price" for a sale. */
export const priceLabel = (t, listing) => t(isRental(listing) ? 'property.rent.monthlyRent' : 'property.price')

const filled = (value) => value !== null && value !== undefined && value !== ''
const months = (t, value) => (filled(value) ? t(Number(value) === 1 ? 'property.rent.monthOne' : 'property.rent.months', { count: formatNumber(value) }) : '')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-12-25" as "25 Dec 2026"; '' when not stated or unreadable. */
export function availableOnText(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''))
  if (!match) return ''
  const [, year, month, day] = match
  return MONTHS[Number(month) - 1] ? `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}` : String(value)
}

/** The brokerage in words: "No brokerage", "₹25,000", "1 × monthly rent". */
export function brokerageText(t, listing) {
  if (listing?.brokerage_type === 'NONE') return t('property.brokerage.NONE')
  if (listing?.brokerage_type === 'FIXED' && Number(listing.brokerage_amount) > 0) return formatMoney(listing.brokerage_amount, listing.country)
  if (listing?.brokerage_type === 'MONTHS_OF_RENT' && Number(listing.brokerage_months) > 0) {
    return t('property.rent.brokerageMonths', { count: formatNumber(listing.brokerage_months) })
  }
  return ''
}

export const tenantsText = (t, listing) => (Array.isArray(listing?.preferred_tenants)
  ? listing.preferred_tenants.map((code) => t(`property.tenant.${code}`)).join(', ')
  : '')

/** A rental's maintenance: in the rent, or its own amount per period ('' when not stated). */
export function rentalMaintenance(t, listing) {
  if (listing?.is_maintenance_included === true) return t('property.rent.maintenanceIncluded')
  if (!(Number(listing?.maintenance_amount) > 0)) return ''
  const period = listing.maintenance_period ? t(`property.maintenancePeriod.${listing.maintenance_period}`) : ''
  return [formatMoney(listing.maintenance_amount, listing.country), period].filter(Boolean).join(' · ')
}

/** A rental's stated terms as rows ({ key, Icon, label, value }); none for a sale. */
export function rentalFacts(t, listing) {
  if (!isRental(listing)) return []
  const yesNo = (value) => (value === true ? t('dash.common.yes') : value === false ? t('dash.common.no') : '')
  return [
    ['security_deposit_amount', Wallet, filled(listing.security_deposit_amount) ? formatMoney(listing.security_deposit_amount, listing.country) : ''],
    ['is_maintenance_included', Wallet, yesNo(listing.is_maintenance_included)],
    ['available_on', CalendarDays, availableOnText(listing.available_on)],
    ['lease_months', Clock, months(t, listing.lease_months)],
    ['lock_in_months', Lock, months(t, listing.lock_in_months)],
    ['notice_months', Timer, months(t, listing.notice_months)],
    ['brokerage_type', BadgePercent, brokerageText(t, listing), 'property.field.brokerage'],
    ['preferred_tenants', Users, tenantsText(t, listing)],
  ]
    .filter(([, , value]) => value)
    .map(([field, Icon, value, labelKey]) => ({ key: field, Icon, label: t(labelKey || `property.field.${field}`), value }))
}

/** Preferred tenants after tapping `code`: "Any" stands alone; another choice replaces it. */
export function toggleTenant(chosen = [], code) {
  if (chosen.includes(code)) return chosen.filter((item) => item !== code)
  return code === 'ANY' ? ['ANY'] : [...chosen.filter((item) => item !== 'ANY'), code]
}
