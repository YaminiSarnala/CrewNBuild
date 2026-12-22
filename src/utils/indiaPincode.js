// An Indian PIN code is exactly six digits 0-9 (web shared/utils/indiaPincode).
// Spaces are only ever taken out ("500 084" is 500084, as the server reads it);
// nothing else is trimmed or picked apart. A key or a paste that would add a
// letter, a symbol or a seventh digit is refused whole: the field keeps what it
// had and the caller says so under it ('location.invalid'). That is why an India
// PIN field has no maxLength: the phone would cut a long paste down to a
// different six-digit PIN code without a word.
import { useState } from 'react'

export const INDIA_PINCODE_LENGTH = 6
const INDIA_PINCODE = /^[0-9]{6}$/
const PARTIAL_INDIA_PINCODE = /^[0-9]{0,6}$/
const withoutSpaces = (value) => String(value ?? '').replace(/\s/g, '')

/** Whether this is a whole Indian PIN code (spaces aside). */
export const isIndiaPincode = (value) => INDIA_PINCODE.test(withoutSpaces(value))

/** What the field may hold after this change: up to six digits, spaces out; null when refused. */
export function acceptedIndiaPincode(text) {
  const cleaned = withoutSpaces(text)
  return PARTIAL_INDIA_PINCODE.test(cleaned) ? cleaned : null
}

/**
 * For an India PIN field: `refused` (show t('location.invalid') under it) and
 * `take(text, setValue)` for its onChangeText.
 */
export function useIndiaPincodeInput() {
  const [refused, setRefused] = useState(false)
  const take = (text, setValue) => {
    const next = acceptedIndiaPincode(text)
    if (next === null) {
      setRefused(true)
      return
    }
    setRefused(false)
    setValue(next)
  }
  return { refused, take }
}
