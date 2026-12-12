import { configureStore } from '@reduxjs/toolkit'
import { configureAuthInterceptors } from '../services/api'
import authReducer, { clearSession, sessionRefreshed } from './authSlice'

export const store = configureStore({
  reducer: {
    auth: authReducer,
  },
})

configureAuthInterceptors({
  getAccessToken: () => store.getState().auth.accessToken,
  onTokenRefreshed: (session) => store.dispatch(sessionRefreshed(session)),
  onAuthenticationExpired: () => store.dispatch(clearSession()),
})
