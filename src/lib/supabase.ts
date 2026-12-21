import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? ''
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''

export const isConfigured =
  /^https?:\/\//.test(SUPABASE_URL) && SUPABASE_ANON_KEY !== '' && !SUPABASE_URL.includes('YOUR-PROJECT')

export const AUTH_STORAGE_KEY = 'las-connect-auth'

/** True when this page load came from a password reset email. Read before the client clears the URL. */
export const openedFromRecovery = /type=recovery/.test(window.location.hash)

// The placeholder is never called: main.tsx shows the setup screen when the app is not configured.
export const supabase = createClient(
  isConfigured ? SUPABASE_URL : 'http://localhost',
  isConfigured ? SUPABASE_ANON_KEY : 'not-configured',
  { auth: { storageKey: AUTH_STORAGE_KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
)
