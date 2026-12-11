// ---------------------------------------------------------------------------
// Port of the web src/redux/authSlice.js.
//
// The one structural change: the web slice reads localStorage SYNCHRONOUSLY at
// module load to seed initialState. SecureStore is async, so instead the slice
// starts empty with `hydrated: false`, and `restoreSession` fills it in on app
// launch. RootNavigator shows the splash until `hydrated` flips true — without
// this the app would flash the landing page before jumping to the dashboard.
// ---------------------------------------------------------------------------
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { appUser } from '../utils/roles'
import { loginUser, signupUser, completeUserProfile } from '../api/auth'
import { loginWithPhoneCode } from '../api/phoneVerification'
import { apiErrorMessage, clearStoredAuth, isSessionRefused, readStoredAuth, refreshSession, writeStoredAuth } from '../api/client'

// Reads the stored session, then confirms it with the server the way the web's
// verifyStoredSession does: the stored user is only a claim until /auth/refresh
// answers. A refused session (401 / 403) is dropped; an unreachable or failing
// server keeps the stored one so the app still opens offline or mid-deploy.
export const restoreSession = createAsyncThunk('auth/restoreSession', async () => {
  const stored = await readStoredAuth()
  if (!stored?.refreshToken) {
    if (stored) await clearStoredAuth()
    return null
  }
  try {
    return await refreshSession()
  } catch (error) {
    // Only a refused refresh (401 / 403) ends the session. No network, a
    // timeout or a server error (5xx, e.g. a deploy) keeps the saved one; the
    // first request after that refreshes again.
    if (isSessionRefused(error)) {
      await clearStoredAuth()
      return null
    }
    return stored
  }
})

export const loginWithCredentials = createAsyncThunk(
  'auth/loginWithCredentials',
  async (credentials, { rejectWithValue }) => {
    try {
      const session = await loginUser(credentials)
      if (!session?.access_token) return rejectWithValue('Unable to login. Please check your credentials.')
      return session
    } catch (error) {
      return rejectWithValue(apiErrorMessage(error, 'Unable to login. Please check your credentials.'))
    }
  },
)

// Port of the web's loginWithWhatsApp: a correct WhatsApp LOGIN code signs in
// exactly as a password does.
export const loginWithWhatsApp = createAsyncThunk(
  'auth/loginWithWhatsApp',
  async (details, { rejectWithValue }) => {
    try {
      const session = await loginWithPhoneCode(details)
      if (!session?.access_token) return rejectWithValue('That code is not right or has expired. Ask for a new one.')
      return session
    } catch (error) {
      if (!error?.response) return rejectWithValue('Cannot reach the server. Check your connection and try again.')
      if (error.response.status >= 500) {
        return rejectWithValue(apiErrorMessage(error, 'Sign-in is temporarily unavailable. Please try again shortly.'))
      }
      return rejectWithValue(apiErrorMessage(error, 'That code is not right or has expired. Ask for a new one.'))
    }
  },
)

export const signupWithProfile = createAsyncThunk(
  'auth/signupWithProfile',
  async (profileDetails, { rejectWithValue }) => {
    try {
      return await signupUser(profileDetails)
    } catch (error) {
      return rejectWithValue(apiErrorMessage(error, 'Unable to create account. Please check the form.'))
    }
  },
)

export const submitProfileCompletion = createAsyncThunk(
  'auth/submitProfileCompletion',
  async (profileDetails, { rejectWithValue }) => {
    try {
      return await completeUserProfile(profileDetails)
    } catch (error) {
      const fields = error?.response?.data?.detail?.fields
      return rejectWithValue(
        apiErrorMessage(error, 'Unable to save your profile. Please check the form.'),
        fields && typeof fields === 'object' ? { fieldErrors: fields } : undefined,
      )
    }
  },
)

export const logoutUser = createAsyncThunk('auth/logoutUser', async () => {
  await clearStoredAuth()
})

const initialState = {
  user: null,
  accessToken: null,
  refreshToken: null,
  status: 'idle',
  errorMessage: '',
  hydrated: false, // false until SecureStore has been read once
}

// Shared handler for login/signup success — both return the same AuthResponse.
function applyAuthResponse(state, payload) {
  state.status = 'succeeded'
  state.user = appUser(payload.user)
  state.accessToken = payload.access_token
  state.refreshToken = payload.refresh_token
  state.errorMessage = ''
  // Fire-and-forget persist; the in-memory cache is updated synchronously
  // inside writeStoredAuth so the axios interceptor sees the token immediately.
  writeStoredAuth({
    user: state.user,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
  })
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuthenticatedUser(state, action) {
      state.user = appUser(action.payload.user)
      state.accessToken = action.payload.accessToken
      state.refreshToken = action.payload.refreshToken
      state.errorMessage = ''
      writeStoredAuth({ ...action.payload, user: state.user })
    },
    // Called by the 401 interceptor listener in App.js
    sessionExpired(state) {
      state.user = null
      state.accessToken = null
      state.refreshToken = null
      state.errorMessage = 'Your session expired. Please sign in again.'
    },
    clearAuthError(state) {
      if (state.status === 'failed') state.status = 'idle'
      state.errorMessage = ''
    },
    // Used after PATCH /auth/complete-profile so profile_complete flips locally
    mergeUser(state, action) {
      if (!state.user) return
      state.user = appUser({ ...state.user, ...action.payload })
      writeStoredAuth({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      })
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(restoreSession.fulfilled, (state, action) => {
        state.hydrated = true
        if (action.payload) {
          state.user = appUser(action.payload.user)
          state.accessToken = action.payload.accessToken
          state.refreshToken = action.payload.refreshToken
        }
      })
      .addCase(restoreSession.rejected, (state) => {
        state.hydrated = true
      })
      .addCase(loginWithCredentials.pending, (state) => {
        state.status = 'loading'
        state.errorMessage = ''
      })
      .addCase(loginWithCredentials.fulfilled, (state, action) => {
        applyAuthResponse(state, action.payload)
      })
      .addCase(loginWithCredentials.rejected, (state, action) => {
        state.status = 'failed'
        state.errorMessage = action.payload || action.error.message
      })
      .addCase(loginWithWhatsApp.pending, (state) => {
        state.status = 'loading'
        state.errorMessage = ''
      })
      .addCase(loginWithWhatsApp.fulfilled, (state, action) => {
        applyAuthResponse(state, action.payload)
      })
      .addCase(loginWithWhatsApp.rejected, (state, action) => {
        state.status = 'failed'
        state.errorMessage = action.payload || action.error.message
      })
      .addCase(signupWithProfile.pending, (state) => {
        state.status = 'loading'
        state.errorMessage = ''
      })
      .addCase(signupWithProfile.fulfilled, (state, action) => {
        applyAuthResponse(state, action.payload)
      })
      .addCase(signupWithProfile.rejected, (state, action) => {
        state.status = 'failed'
        state.errorMessage = action.payload || action.error.message
      })
      .addCase(submitProfileCompletion.pending, (state) => {
        state.status = 'loading'
        state.errorMessage = ''
      })
      .addCase(submitProfileCompletion.fulfilled, (state, action) => {
        state.status = 'succeeded'
        state.user = appUser({ ...state.user, ...action.payload })
        writeStoredAuth({
          user: state.user,
          accessToken: state.accessToken,
          refreshToken: state.refreshToken,
        })
      })
      .addCase(submitProfileCompletion.rejected, (state, action) => {
        state.status = 'failed'
        state.errorMessage = action.payload || action.error.message
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null
        state.accessToken = null
        state.refreshToken = null
        state.status = 'idle'
        state.errorMessage = ''
      })
  },
})

export const { setAuthenticatedUser, sessionExpired, clearAuthError, mergeUser } = authSlice.actions
export default authSlice.reducer
