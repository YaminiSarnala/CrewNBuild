// The server renamed the Builder role from CONTRACTOR to BUILDER (live web:
// SignupPage sends BUILDER and maps an old CONTRACTOR to it). Inside the app the
// builder dashboard, tabs and checks still use 'CONTRACTOR', so:
//   - a signed-in user's role is read through appRole (BUILDER -> CONTRACTOR);
//   - a role sent to the server goes through apiRole (CONTRACTOR -> BUILDER);
//   - a role on server data (request sender, client type) is tested with isBuilderRole.

export const isBuilderRole = (role) => {
  const value = String(role || '').toUpperCase()
  return value === 'BUILDER' || value === 'CONTRACTOR'
}

export const appRole = (role) => (isBuilderRole(role) ? 'CONTRACTOR' : role)

export const apiRole = (role) => (isBuilderRole(role) ? 'BUILDER' : role)

/** The signed-in user with its role in the app's terms. */
export const appUser = (user) => (user && isBuilderRole(user.role) ? { ...user, role: 'CONTRACTOR' } : user)
