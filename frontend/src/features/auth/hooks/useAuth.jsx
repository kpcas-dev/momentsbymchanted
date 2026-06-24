import { createContext, useContext, useEffect, useMemo, useState } from 'react'
const AuthContext = createContext(null)
const readUser = () => { try { return JSON.parse((localStorage.getItem('moments_user') || sessionStorage.getItem('moments_user')) || 'null') } catch { return null } }
const clearSession = () => { localStorage.removeItem('moments_token'); localStorage.removeItem('moments_user'); sessionStorage.removeItem('moments_token'); sessionStorage.removeItem('moments_user') }
const tokenExpiry = (token) => { try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000 } catch { return null } }
export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUser)
  const [accessToken, setAccessToken] = useState(() => localStorage.getItem('moments_token') || sessionStorage.getItem('moments_token'))
  const logout = () => { clearSession(); setAccessToken(null); setUser(null) }
  useEffect(() => { const onExpired = () => logout(); window.addEventListener('moments:session-expired', onExpired); return () => window.removeEventListener('moments:session-expired', onExpired) }, [])
  useEffect(() => {
    const expiry = accessToken && tokenExpiry(accessToken)
    if (!expiry) return undefined
    const remaining = expiry - Date.now()
    const expire = () => { sessionStorage.setItem('moments_auth_message', 'Your session expired. Please sign in again to continue.'); logout() }
    if (remaining <= 0) { expire(); return undefined }
    const timer = window.setTimeout(expire, remaining)
    return () => window.clearTimeout(timer)
  }, [accessToken])
  const value = useMemo(() => ({
    user,
    login: (session, remember = false) => { clearSession(); const target = remember ? localStorage : sessionStorage; target.setItem('moments_token', session.access_token); target.setItem('moments_user', JSON.stringify(session.user)); setAccessToken(session.access_token); setUser(session.user) },
    logout
  }), [user])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export const useAuth = () => useContext(AuthContext)
