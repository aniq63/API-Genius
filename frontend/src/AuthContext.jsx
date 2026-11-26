import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { authApi, clearToken, getToken, setToken, UNAUTHORIZED_EVENT } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authMode, setAuthMode] = useState(null)

  useEffect(() => {
    if (!getToken()) {
      setLoading(false)
      return
    }
    authApi
      .me()
      .then(setUser)
      .catch(() => clearToken())
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    const handleUnauthorized = () => setUser(null)
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
  }, [])

  const login = useCallback(async (payload) => {
    const session = await authApi.login(payload)
    setToken(session.access_token)
    const me = await authApi.me()
    setUser(me)
    setAuthMode(null)
    return me
  }, [])

  const register = useCallback(async (payload) => {
    await authApi.register(payload)
    const session = await authApi.login({
      email: payload.email,
      password: payload.password,
    })
    setToken(session.access_token)
    const me = await authApi.me()
    setUser(me)
    setAuthMode(null)
    return me
  }, [])

  const logout = useCallback(() => {
    clearToken()
    setUser(null)
    setAuthMode(null)
  }, [])

  const openAuth = useCallback((mode = 'login') => setAuthMode(mode), [])
  const closeAuth = useCallback(() => setAuthMode(null), [])

  const value = useMemo(
    () => ({
      user,
      loading,
      authMode,
      login,
      register,
      logout,
      openAuth,
      closeAuth,
    }),
    [user, loading, authMode, login, register, logout, openAuth, closeAuth],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
