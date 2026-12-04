// The Site Engineer's Store: a project's materials (one row per product and variant),
// the usage recorded there and each material's movements (received / used).
// Port of the web features/shop/materialStoreApi.js (restructured server only).
import { apiClient } from './client'

const storeUrl = (projectId) => `/projects/${encodeURIComponent(projectId)}/material-store`

/** { items, can_record_usage, can_set_threshold } */
export const fetchMaterialStore = async (projectId) => (await apiClient.get(storeUrl(projectId))).data

/** { item, movements } */
export const fetchMaterialMovements = async (projectId, stockId) =>
  (await apiClient.get(`${storeUrl(projectId)}/${encodeURIComponent(stockId)}/movements`)).data

/** body: { quantity, unit, used_on: 'YYYY-MM-DD', note } */
export const recordMaterialUsage = async (projectId, stockId, body) =>
  (await apiClient.post(`${storeUrl(projectId)}/${encodeURIComponent(stockId)}/usage`, body)).data

/** body: { minimum_stock, unit } — 0 turns the low-stock level off. */
export const setMaterialThreshold = async (projectId, stockId, body) =>
  (await apiClient.put(`${storeUrl(projectId)}/${encodeURIComponent(stockId)}/threshold`, body)).data