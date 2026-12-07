import { apiClient } from './client'

export async function fetchNotifications() {
  return (await apiClient.get('/notifications')).data
}

// One notification read (web markNotificationRead).
export async function markNotificationRead(notificationId) {
  return (await apiClient.post(`/notifications/${notificationId}/read`)).data
}

export async function markNotificationsRead() {
  return (await apiClient.post('/notifications/read-all')).data
}

export async function markModuleNotificationsRead(moduleName) {
  return (await apiClient.post('/notifications/read-module', null, { params: { module: moduleName } })).data
}


// Marks unread notifications of these explicit categories (notification.category) read.
export async function markCategoryNotificationsRead(categories) {
  return (await apiClient.post('/notifications/read-module', null, { params: { category: categories.join(',') } })).data
}