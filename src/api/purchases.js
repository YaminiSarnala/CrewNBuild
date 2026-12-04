// A Site Engineer's purchase requests (placed from the cart): the list, one request,
// and confirming a delivered line. Port of the web features/shop/purchaseApi.js.
import { apiClient } from './client'

const orderUrl = (id) => `/marketplace/orders/${encodeURIComponent(id)}`

export const fetchEngineerPurchases = async () => (await apiClient.get('/marketplace/orders')).data
export const fetchEngineerPurchase = async (id) => (await apiClient.get(orderUrl(id))).data
export const receivePurchaseItem = async (id, lineId) =>
  (await apiClient.post(`${orderUrl(id)}/items/${encodeURIComponent(lineId)}/receive`)).data