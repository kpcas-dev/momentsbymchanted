import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Camera, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { authService } from '../services/authService'
import { useAuth } from '../hooks/useAuth'

export function LoginPage() {
  const [email, setEmail] = useState(() => localStorage.getItem('moments_remembered_email') || '')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(Boolean(localStorage.getItem('moments_remembered_email')))
  const [showPassword, setShowPassword] = useState(false)
  const [notice] = useState(() => { const message = sessionStorage.getItem('moments_auth_message'); sessionStorage.removeItem('moments_auth_message'); return message })
  const navigate = useNavigate()
  const { login } = useAuth()
  const mutation = useMutation({
    mutationFn: authService.login,
    onSuccess: (result) => {
      if (remember) localStorage.setItem('moments_remembered_email', email)
      else localStorage.removeItem('moments_remembered_email')
      login(result.data, remember)
      navigate('/', { replace: true })
    }
  })
  const submit = (event) => { event.preventDefault(); mutation.mutate({ email, password }) }

  return <main className="grid min-h-screen place-items-center p-5"><section className="surface grid w-full max-w-4xl overflow-hidden md:grid-cols-[1.15fr_.85fr]"><div className="hidden min-h-[520px] flex-col justify-between bg-gradient-to-br from-[#3d0b0b] via-[#160707] to-black p-10 md:flex"><Camera className="text-gold" size={34}/><div><p className="text-sm uppercase tracking-[.3em] text-gold">Internal POS</p><h1 className="mt-3 font-serif text-5xl leading-tight text-cream">Every moment, beautifully accounted for.</h1></div><p className="text-sm text-stone-400">A calm control room for a lively photobooth business.</p></div><form onSubmit={submit} className="p-8 sm:p-10"><p className="text-xs font-semibold uppercase tracking-[.23em] text-gold">Welcome back</p><h2 className="mt-2 font-serif text-3xl text-cream">Sign in to Moments</h2><p className="mt-2 text-sm text-stone-400">Use your assigned internal account.</p><div className="mt-8 space-y-5"><label className="block text-sm text-stone-300">Email<input autoComplete="email" className="input mt-2" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required/></label><label className="block text-sm text-stone-300">Password<span className="relative mt-2 block"><input autoComplete="current-password" className="input pr-12" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} required/><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 px-3 text-stone-400 hover:text-cream">{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></span></label><label className="flex cursor-pointer items-center gap-2 text-sm text-stone-300"><input className="size-4 accent-wine" type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)}/>Remember my email and keep me signed in</label>{notice && <p className="rounded-lg bg-amber-950/50 px-3 py-2 text-sm text-amber-200">{notice}</p>}{mutation.error && <p className="text-sm text-red-300">{mutation.error.message}</p>}<button disabled={mutation.isPending} className="btn-primary w-full"><LockKeyhole size={17}/>{mutation.isPending ? 'Signing in…' : 'Sign in securely'}</button></div><p className="mt-5 text-xs text-stone-500">Your password is never saved by this app.</p></form></section></main>
}
