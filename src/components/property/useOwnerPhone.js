// The owner's phone for a listing a buyer is looking at (property details and the
// Contact Owner sheet). Asked once per listing while the app runs, with the
// buyer's own account number; the server decides everything (who may see it,
// limits, the record and the seller's notice).
//
// Returns null when not `enabled`, else { phone, name, errorKey, loading }.
import { useEffect, useState } from 'react'
import { revealOwnerContact } from '../../api/properties'

// The text key for a refused reveal.
function errorKeyFor(error) {
  const status = error?.response?.status
  const detail = String(error?.response?.data?.detail || '')
  if (status === 429) return 'property.owner.error.limit'
  if (status === 422) return 'property.owner.error.invalid'
  if (status === 404) return 'property.owner.error.gone'
  if (status === 400 && detail.startsWith('Add your mobile number')) return 'property.owner.error.noAccountPhone'
  if (status === 400 && detail.startsWith('Enter the mobile number')) return 'property.owner.error.notYours'
  if (status === 400 && detail.startsWith('This is your own')) return 'property.owner.error.own'
  return 'property.owner.error.failed'
}

// One request per buyer and listing (the details page and the sheet share it).
const asked = new Map()

export default function useOwnerPhone(listing, account, enabled) {
  const [answer, setAnswer] = useState({ key: '', phone: '', name: '', errorKey: '' })
  const listingId = listing?.id || ''
  // An accepted request already puts the phone on the listing.
  const shownByServer = listing?.can_view_contact ? (listing.seller_phone || '') : ''
  const key = enabled && listingId && !shownByServer ? `${account?.id || ''}|${listingId}` : ''
  const accountPhone = String(account?.phone || '').replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, '')

  useEffect(() => {
    if (!key) return undefined
    let cancelled = false
    if (!accountPhone) {
      setAnswer({ key, phone: '', name: '', errorKey: 'property.owner.error.noAccountPhone' })
      return undefined
    }
    if (!asked.has(key)) asked.set(key, revealOwnerContact(listingId, accountPhone))
    asked.get(key)
      .then((owner) => {
        if (!cancelled) setAnswer({ key, phone: owner?.owner_phone || '', name: owner?.owner_name || '', errorKey: owner?.owner_phone ? '' : 'property.owner.noPhone' })
      })
      .catch((error) => {
        asked.delete(key) // a refusal may be retried on a later opening
        if (!cancelled) setAnswer({ key, phone: '', name: '', errorKey: errorKeyFor(error) })
      })
    return () => { cancelled = true }
  }, [key, listingId, accountPhone])

  if (!enabled || !listingId) return null
  if (shownByServer) return { phone: shownByServer, name: listing.seller_name || '', errorKey: '', loading: false }
  if (answer.key !== key) return { phone: '', name: '', errorKey: '', loading: true }
  return { phone: answer.phone, name: answer.name, errorKey: answer.errorKey, loading: false }
}

/** "+91 98765 43210" for a 10-digit Indian number; anything else as it is. */
export function displayPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
  return phone ? `+91 ${phone}` : ''
}

export const callUrl = (phone) => `tel:+91${String(phone || '').replace(/\D/g, '').slice(-10)}`
