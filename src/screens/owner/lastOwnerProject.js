// The owner's last opened project, kept for the session (web: the stored
// project id OwnerDashboard resolves a notification's section against).
let lastProjectId = null

export function rememberOwnerProject(projectId) {
  if (projectId != null) lastProjectId = String(projectId)
}

export function lastOwnerProjectId() {
  return lastProjectId
}
