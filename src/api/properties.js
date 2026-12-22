import { apiClient } from './client'

// Property listings — houses and plots for sale.
//
// One module for both roles. A House Owner and a Builder call exactly these
// endpoints against exactly one backend entity; there is no per-role property
// API and no second property model.
//
// The seller is always taken from the authenticated token on the server, so no
// function here sends a seller id.

/**
 * The Buy search, as the web uses it: GET /property-listings/search with the
 * query from components/property/buySearch (array filters as repeated keys,
 * e.g. bhk=2&bhk=3). Answers { listings, total, page, page_size, cities }.
 */
export async function searchPropertyListings(params = {}) {
  const response = await apiClient.get('/property-listings/search', { params, paramsSerializer: { indexes: null } })
  return response.data
}

/**
 * Localities, societies and landmarks for the Buy search box (2+ letters).
 * Answers { suggestions: [{ locality, pincode, city, label }], india_post }.
 */
export async function fetchPropertyLocalities(query, city = '', listingType = 'SALE') {
  const params = { q: query, ...(city ? { city } : {}), ...(listingType === 'RENT' ? { listing_type: 'RENT' } : {}) }
  const response = await apiClient.get('/property-listings/localities', { params })
  return response.data
}

/** Published listings any signed-in user may browse. Filters are the ones the backend supports. */
export async function fetchPropertyListings(filters = {}) {
  const params = {}
  if (filters.search) params.search = filters.search
  if (filters.propertyType) params.property_type = filters.propertyType
  if (filters.listingType) params.listing_type = filters.listingType
  if (filters.pincode) params.pincode = filters.pincode
  if (filters.city) params.city = filters.city
  if (filters.minPrice) params.min_price = filters.minPrice
  if (filters.maxPrice) params.max_price = filters.maxPrice
  if (filters.bedrooms) params.bedrooms = filters.bedrooms
  const response = await apiClient.get('/property-listings', { params })
  return response.data
}

/** One listing (gallery included). Seller contact is included only when the backend says it may be. */
export async function fetchPropertyListing(listingId) {
  const response = await apiClient.get(`/property-listings/${listingId}`)
  return response.data
}

/** The signed-in seller's own listings, every status included. */
export async function fetchMyPropertyListings() {
  const response = await apiClient.get('/property-listings/mine')
  return response.data
}

// ---- Seller side (web PropertyBuySellHub "Sell" tab) -------------------------
// The seller is always taken from the token on the server; nothing here sends one.
export async function createPropertyListing(listingDetails) {
  const response = await apiClient.post('/property-listings', listingDetails)
  return response.data
}

export async function updatePropertyListing(listingId, changes) {
  const response = await apiClient.patch(`/property-listings/${listingId}`, changes)
  return response.data
}

/** Publish, withdraw, mark under offer, sold or (a rental) rented. The backend enforces legal moves. */
export async function updatePropertyListingStatus(listingId, status) {
  const response = await apiClient.patch(`/property-listings/${listingId}/status`, { status })
  return response.data
}

/** Replace the gallery with this ordered list of /files/upload URLs. */
export async function updatePropertyListingImages(listingId, imageUrls) {
  const response = await apiClient.put(`/property-listings/${listingId}/images`, { image_urls: imageUrls })
  return response.data
}

export async function deletePropertyListing(listingId) {
  const response = await apiClient.delete(`/property-listings/${listingId}`)
  return response.data
}

export async function sendPropertyRequest(listingId, offerAmount) {
  const response = await apiClient.post(`/property-listings/${listingId}/request`, {
    offer_amount: offerAmount === '' || offerAmount === undefined || offerAmount === null ? null : Number(offerAmount),
  })
  return response.data
}

/** Enquiries on one of the caller's own listings. */
export async function fetchPropertyListingRequests(listingId) {
  const response = await apiClient.get(`/property-listings/${listingId}/requests`)
  return response.data
}
/**
 * The owner's name and phone for a listing (Buy & Sell → property details / Contact
 * Owner), asked with the buyer's own account number. The server decides who may see
 * it, applies its limits, records the reveal and tells the seller.
 * Answers { owner_name, owner_phone }.
 */
export async function revealOwnerContact(listingId, phone) {
  const response = await apiClient.post(`/property-listings/${listingId}/owner-contact`, { phone })
  return response.data
}

// One view per listing per app session (the server counts a viewer once a day anyway).
const sentViews = new Set()

/**
 * Count one view of a listing's details for its seller (never the seller's own; the
 * caller checks). Never throws: a view that cannot be sent is simply not counted.
 */
export async function recordPropertyView(reference, viewerId = '') {
  const code = String(reference || '').toUpperCase().replace(/^(SE|BY)-/, '')
  const key = `${viewerId}|${code}`
  if (!code || sentViews.has(key)) return
  sentViews.add(key)
  try {
    await apiClient.post(`/property-listings/public/${encodeURIComponent(reference)}/views`)
  } catch {
    /* not counted */
  }
}

/**
 * A listing by its Property ID (SE-…), only when it is on the market: the public
 * preview must answer first, then the full listing is read under the usual rules.
 */
export async function fetchListingByReference(reference) {
  const code = encodeURIComponent(reference)
  await apiClient.get(`/property-listings/public/${code}`)
  const response = await apiClient.get(`/property-listings/reference/${code}`)
  return response.data
}
