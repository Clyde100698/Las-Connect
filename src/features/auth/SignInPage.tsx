import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Field, Modal, PageTitle, Tabs } from '../../components/ui'
import { isNetworkError } from '../../lib/errors'
import { SCHOOL } from '../../lib/labels'
import { showCode } from '../../lib/school'
import { supabase } from '../../lib/supabase'
import { useAuth } from './AuthProvider'

type Mode = 'in' | 'up' | 'forgot'
type Errors = Partial<Record<'last' | 'first' | 'email' | 'password' | 'code' | 'agree' | 'form', string>>

const MAX_FAILS = 5
const COOLDOWN_MS = 30_000
const OFFLINE = 'No internet connection. Check your signal and try again.'

export function SignInPage() {
  const { notice, clearNotice } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // /join?code=... comes from the class QR code or link, so the learner never types the code.
  const joining = pathname === '/join' ? (params.get('code') ?? '') : ''
  const [mode, setMode] = useState<Mode>(pathname === '/join' ? 'up' : 'in')
  const [form, setForm] = useState({ last: '', first: '', email: '', password: '', code: joining.length === 8 ? showCode(joining) : joining, agree: false })
  const [errors, setErrors] = useState<Errors>({})
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [privacy, setPrivacy] = useState(false)
  const [fails, setFails] = useState(0)
  const [lockedUntil, setLockedUntil] = useState(0)
  const [now, setNow] = useState(Date.now)
  const wait = Math.max(0, Math.ceil((lockedUntil - now) / 1000))

  useEffect(() => {
    if (lockedUntil <= Date.now()) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [lockedUntil])

  const set = (change: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...change }))
    setErrors((e) => ({ ...e, form: undefined, ...Object.fromEntries(Object.keys(change).map((k) => [k, undefined])) }))
  }
  const change = (next: Mode) => {
    setMode(next)
    setErrors({})
    setInfo(null)
  }

  const validate = (): Errors => {
    const e: Errors = {}
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Enter your email address.'
    if (mode === 'in' && !form.password) e.password = 'Enter your password.'
    if (mode === 'up') {
      if (!form.last.trim()) e.last = 'Enter your last name.'
      if (!form.first.trim()) e.first = 'Enter your first name.'
      if (form.password.length < 8) e.password = 'Use at least 8 characters.'
      if (!form.code.trim()) e.code = 'Enter the code your teacher gave you.'
      if (!form.agree) e.agree = 'Please read and agree to the data privacy notice.'
    }
    return e
  }

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    clearNotice()
    setInfo(null)
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length || busy) return
    setBusy(true)
    try {
      const error = mode === 'in' ? await signIn() : mode === 'up' ? await signUp() : await forgot()
      if (error) setErrors({ form: error })
    } catch (e) {
      setErrors({ form: isNetworkError(e) ? OFFLINE : 'Something went wrong. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  const signIn = async (): Promise<string | null> => {
    const { error } = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password })
    if (!error) return null
    if (isNetworkError(error)) return OFFLINE
    if (error.code === 'email_not_confirmed') return 'Check your email to confirm your account, then sign in.'
    if (error.status === 429) return 'Too many attempts. Please wait a few minutes and try again.'
    if (error.code !== 'invalid_credentials') return 'Could not sign in. Please try again.'
    if (fails + 1 >= MAX_FAILS) {
      setFails(0)
      setNow(Date.now())
      setLockedUntil(Date.now() + COOLDOWN_MS)
    } else {
      setFails(fails + 1)
    }
    return 'Wrong email or password.'
  }

  const signUp = async (): Promise<string | null> => {
    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        data: { first_name: form.first.trim(), last_name: form.last.trim(), code: form.code.trim() },
        emailRedirectTo: window.location.origin,
      },
    })
    if (error) {
      if (isNetworkError(error)) return OFFLINE
      if (error.code === 'user_already_exists' || /already registered/i.test(error.message)) return 'This email already has an account. Sign in instead.'
      if (error.code === 'weak_password') return 'This password is too easy to guess. Choose a stronger one.'
      if (error.status === 429) return 'Too many attempts. Please wait a few minutes and try again.'
      return 'Could not create your account. Check your class code and try again.'
    }
    if (pathname === '/join') navigate('/', { replace: true })
    if (!data.session) {
      change('in')
      setInfo('Check your email to confirm your account, then sign in.')
    }
    return null
  }

  const forgot = async (): Promise<string | null> => {
    const { error } = await supabase.auth.resetPasswordForEmail(form.email.trim(), { redirectTo: `${window.location.origin}/reset` })
    if (error) {
      if (isNetworkError(error)) return OFFLINE
      return error.status === 429 ? 'Too many requests. Please wait a few minutes and try again.' : 'Could not send the email. Please try again.'
    }
    change('in')
    setInfo('If this email has an account, a link to set a new password is on its way.')
    return null
  }

  const title = mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Reset password'
  return (
    <>
      <PageTitle title={title} intro={mode === 'up' ? 'Use your class code to join your section.' : undefined} />
      {mode !== 'forgot' && (
        <div className="mb-4">
          <Tabs label="Sign in or create an account" value={mode} onChange={change} tabs={[['in', 'Sign in'], ['up', 'Create account']]} />
        </div>
      )}
      {(notice ?? info) && <p role="status" className="mb-4 rounded-lg bg-info-soft p-3 font-medium text-info">{notice ?? info}</p>}
      <div>
        <form onSubmit={(e) => void submit(e)} noValidate className="space-y-3">
          {mode === 'up' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Last name" error={errors.last}>
                {(p) => <input {...p} className="control" autoComplete="family-name" maxLength={50} value={form.last} onChange={(e) => set({ last: e.target.value })} />}
              </Field>
              <Field label="First name" error={errors.first}>
                {(p) => <input {...p} className="control" autoComplete="given-name" maxLength={50} value={form.first} onChange={(e) => set({ first: e.target.value })} />}
              </Field>
            </div>
          )}
          <Field label="Email" error={errors.email}>
            {(p) => <input {...p} className="control" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />}
          </Field>
          {mode !== 'forgot' && (
            <Field label="Password" error={errors.password} hint={mode === 'up' ? 'At least 8 characters.' : undefined}>
              {(p) => <input {...p} className="control" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={form.password} onChange={(e) => set({ password: e.target.value })} />}
            </Field>
          )}
          {mode === 'up' && (
            <>
              <Field label="Class code" error={errors.code} hint="Your adviser will give you this.">
                {(p) => <input {...p} className="control" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="K7MQ-4XPA" value={form.code} onChange={(e) => set({ code: e.target.value })} />}
              </Field>
              <div>
                <label className="flex cursor-pointer gap-3">
                  <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[rgb(var(--brand))]" checked={form.agree} aria-invalid={!!errors.agree}
                    onChange={(e) => set({ agree: e.target.checked })} />
                  <span>I agree to the school's data privacy notice. LAS CONNECT collects only my name, email and section for class access.</span>
                </label>
                <button type="button" className="link min-h-[2.75rem]" onClick={() => setPrivacy(true)}>Read the data privacy notice</button>
                {errors.agree && <p role="alert" className="text-sm font-medium text-danger">{errors.agree}</p>}
              </div>
            </>
          )}
          {errors.form && <p role="alert" className="font-medium text-danger">{errors.form}</p>}
          <Button type="submit" className="min-h-[3rem] w-full text-lg" busy={busy} disabled={mode === 'in' && wait > 0}>
            {mode === 'in' ? (wait > 0 ? `Try again in ${wait} seconds` : 'Sign in') : mode === 'up' ? 'Create account' : 'Send reset link'}
          </Button>
          {mode === 'in' && <Button variant="quiet" className="w-full" onClick={() => change('forgot')}>Forgot password?</Button>}
          {mode === 'forgot' && <Button variant="quiet" className="w-full" onClick={() => change('in')}>Back to sign in</Button>}
        </form>
      </div>
      {privacy && (
        <Modal title="Data privacy notice" onClose={() => setPrivacy(false)}>
          <div className="space-y-3">
            <p>{SCHOOL} runs LAS CONNECT. The Data Privacy Act of 2012 (Republic Act No. 10173) applies to the information you give here.</p>
            <p><strong>What we collect:</strong> your name, email and section. The app also keeps the work you submit, your scores and your teacher's feedback.</p>
            <p><strong>Why:</strong> to give you the right lessons and let your teacher check your work.</p>
            <p><strong>Who can see it:</strong> you, your teacher in each subject, your adviser, and the school administrator. It is not sold or used for advertising.</p>
            <p><strong>Your rights:</strong> you may ask the school administrator to see, correct or delete your information. If you are under 18, please read this with your parent or guardian.</p>
          </div>
          <div className="mt-5 text-right"><Button onClick={() => setPrivacy(false)}>Close</Button></div>
        </Modal>
      )}
    </>
  )
}
