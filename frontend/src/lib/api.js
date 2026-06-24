import axios from 'axios'
import { env } from '../app/config/env'
export const api = axios.create({ baseURL: env.apiUrl, headers: { 'Content-Type': 'application/json' } })
const accessToken = () => localStorage.getItem('moments_token') || sessionStorage.getItem('moments_token')
const endSession = () => {
  localStorage.removeItem('moments_token'); localStorage.removeItem('moments_user')
  sessionStorage.removeItem('moments_token'); sessionStorage.removeItem('moments_user')
  sessionStorage.setItem('moments_auth_message', 'Your session expired. Please sign in again to continue.')
  window.dispatchEvent(new Event('moments:session-expired'))
}
api.interceptors.request.use((config) => { const token = accessToken(); if (token) config.headers.Authorization = `Bearer ${token}`; return config })
api.interceptors.response.use((response) => response.data, (error) => {
  const isLoginRequest = error.config?.url?.endsWith('/auth/login')
  if (error.response?.status === 401 && !isLoginRequest) endSession()
  return Promise.reject(new Error(error.response?.data?.message ?? (error.response?.status === 401 ? 'Your session expired. Please sign in again.' : 'Something went wrong. Please try again.')))
})
