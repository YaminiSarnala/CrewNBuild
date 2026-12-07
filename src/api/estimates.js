import { apiClient } from './client'

export async function calculatePublicEstimate(payload) {
  return (await apiClient.post('/estimates/calculate', payload)).data
}

export async function saveEstimate(payload) {
  return (await apiClient.post('/estimates', payload)).data
}

// The public Get Estimate page only: state, city and PIN are sent separately
// and verified against India Post by the server before anything is calculated
// (web services/estimates.calculateVerifiedEstimate).
export async function calculateVerifiedEstimate(payload) {
  return (await apiClient.post('/estimates/public-calculate', payload)).data
}
