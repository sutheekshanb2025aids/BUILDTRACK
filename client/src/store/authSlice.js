import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { apiErrorMessage, authApi } from '../services/api'

export const initializeSession = createAsyncThunk('auth/initialize', async (_, { rejectWithValue }) => {
  try {
    return await authApi.refresh()
  } catch (error) {
    return rejectWithValue(apiErrorMessage(error))
  }
})

export const login = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    return await authApi.login(credentials)
  } catch (error) {
    return rejectWithValue(apiErrorMessage(error))
  }
})

export const register = createAsyncThunk('auth/register', async (details, { rejectWithValue }) => {
  try {
    return await authApi.register(details)
  } catch (error) {
    return rejectWithValue(apiErrorMessage(error))
  }
})

export const logout = createAsyncThunk('auth/logout', async (_, { rejectWithValue }) => {
  try {
    return await authApi.logout()
  } catch (error) {
    return rejectWithValue(apiErrorMessage(error))
  }
})

export const logoutAll = createAsyncThunk('auth/logoutAll', async (_, { rejectWithValue }) => {
  try {
    return await authApi.logoutAll()
  } catch (error) {
    return rejectWithValue(apiErrorMessage(error))
  }
})

export const requestPasswordReset = createAsyncThunk(
  'auth/requestPasswordReset',
  async (details, { rejectWithValue }) => {
    try {
      return await authApi.forgotPassword(details)
    } catch (error) {
      return rejectWithValue(apiErrorMessage(error))
    }
  },
)

export const resetPassword = createAsyncThunk('auth/resetPassword', async (details, { rejectWithValue }) => {
  try {
    return await authApi.resetPassword(details)
  } catch (error) {
    return rejectWithValue(apiErrorMessage(error))
  }
})

export const changePassword = createAsyncThunk('auth/changePassword', async (details, { rejectWithValue }) => {
  try {
    return await authApi.changePassword(details)
  } catch (error) {
    return rejectWithValue(apiErrorMessage(error))
  }
})

const initialState = {
  status: 'loading',
  user: null,
  accessToken: null,
  error: null,
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearAuthError(state) {
      state.error = null
    },
    sessionRefreshed(state, action) {
      state.status = 'authenticated'
      state.user = action.payload.user
      state.accessToken = action.payload.accessToken
      state.error = null
    },
    clearSession(state) {
      state.status = 'unauthenticated'
      state.user = null
      state.accessToken = null
      state.error = null
    },
  },
  extraReducers(builder) {
    builder
      .addCase(initializeSession.pending, (state) => {
        state.status = 'loading'
      })
      .addCase(initializeSession.fulfilled, (state, action) => {
        state.status = 'authenticated'
        state.user = action.payload.user
        state.accessToken = action.payload.accessToken
        state.error = null
      })
      .addCase(initializeSession.rejected, (state) => {
        state.status = 'unauthenticated'
        state.user = null
        state.accessToken = null
      })
      .addCase(login.pending, (state) => {
        state.error = null
      })
      .addCase(login.fulfilled, (state, action) => {
        state.status = 'authenticated'
        state.user = action.payload.user
        state.accessToken = action.payload.accessToken
        state.error = null
      })
      .addCase(login.rejected, (state, action) => {
        state.error = action.payload
      })
      .addCase(register.fulfilled, (state, action) => {
        state.status = 'authenticated'
        state.user = action.payload.user
        state.accessToken = action.payload.accessToken
        state.error = null
      })
      .addCase(register.rejected, (state, action) => {
        state.error = action.payload
      })
      .addMatcher(
        (action) => [
          requestPasswordReset.pending,
          resetPassword.pending,
          changePassword.pending,
        ].some((actionCreator) => actionCreator.match(action)),
        (state) => {
          state.error = null
        },
      )
      .addMatcher(
        (action) => logout.fulfilled.match(action) || logout.rejected.match(action)
          || logoutAll.fulfilled.match(action) || logoutAll.rejected.match(action),
        (state) => {
          state.status = 'unauthenticated'
          state.user = null
          state.accessToken = null
          state.error = null
        },
      )
      .addMatcher(
        (action) => action.type.endsWith('/rejected')
          && ['auth/requestPasswordReset', 'auth/resetPassword', 'auth/changePassword'].some(
            (prefix) => action.type.startsWith(prefix),
          ),
        (state, action) => {
          state.error = action.payload
        },
      )
  },
})

export const { clearAuthError, clearSession, sessionRefreshed } = authSlice.actions
export default authSlice.reducer
