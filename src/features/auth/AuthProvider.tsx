import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { fetchProfile } from '../../lib/api'
import { INACTIVE_MESSAGE } from '../../lib/labels'
import { clearLastProfile, readLastProfile, saveLastProfile } from '../../lib/lastProfile'
import { downloadsDb } from '../../lib/offlineDb'
import { AUTH_STORAGE_KEY, openedFromRecovery, supabase } from '../../lib/supabase'
import type { LastProfile } from '../../lib/types'

interface Auth {
  /** The signed-in person. Offline, this is the last profile seen on this device. */
  user: LastProfile | null
  loading: boolean
  /** The server could not be reached and nobody has signed in on this device before. */
  loadError: unknown
  retry: () => void
  /** Shown on the sign-in screen, e.g. for an inactive account. */
  notice: string | null
  clearNotice: () => void
  recovery: boolean
  endRecovery: () => void
  signOut: (notice?: string) => Promise<void>
  /** Signed in with a temporary password: choose a new one before anything else. */
  mustChangePassword: boolean
  /** Read the profile again, e.g. after joining a section. */
  reload: () => Promise<unknown>
}

const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}

/** For screens that only render when signed in. */
export function useUser(): LastProfile {
  const { user } = useAuth()
  if (!user) throw new Error('useUser needs a signed-in user')
  return user
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [cached, setCached] = useState(readLastProfile)
  // undefined: not known yet. null: signed out.
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [notice, setNotice] = useState<string | null>(null)
  const [recovery, setRecovery] = useState(openedFromRecovery)

  const forget = useCallback(() => {
    clearLastProfile()
    setCached(null)
    setUserId(null)
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (session) setUserId(session.user.id)
      else if (event === 'SIGNED_OUT') forget()
      // No session but one is still stored: it expired and could not be renewed without a connection.
      // Keep the last profile so saved files and drafts still work. Renewal continues in the background.
      else if (!(localStorage.getItem(AUTH_STORAGE_KEY) && readLastProfile())) forget()
    })
    return () => data.subscription.unsubscribe()
  }, [forget])

  const signOut = useCallback(async (message?: string) => {
    setNotice(message ?? null)
    if (navigator.onLine) await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
    // signOut keeps the session when the server cannot be reached. Leaving must always work.
    localStorage.removeItem(AUTH_STORAGE_KEY)
    forget()
  }, [forget])

  const profile = useQuery({
    queryKey: ['me', userId],
    queryFn: () => fetchProfile(userId as string),
    enabled: !!userId,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  })

  useEffect(() => {
    if (profile.data === undefined || !userId) return
    if (!profile.data?.active) {
      void signOut(INACTIVE_MESSAGE)
      return
    }
    saveLastProfile({ ...profile.data, section: profile.data.section?.active ? profile.data.section : null })
    // A closed school year leaves the section behind: the learner joins a new one.
    setCached({ ...profile.data, section: profile.data.section?.active ? profile.data.section : null })
    void downloadsDb.clearOthers(profile.data.id).catch(() => undefined)
  }, [profile.data, userId, signOut])

  const user = userId === null ? null : cached && (userId === undefined || cached.id === userId) ? cached : null
  const value = useMemo<Auth>(() => ({
    user,
    loading: userId === undefined ? !user : !!userId && !user && !profile.error,
    loadError: userId && !user ? profile.error : null,
    retry: () => void profile.refetch(),
    notice,
    clearNotice: () => setNotice(null),
    recovery,
    endRecovery: () => setRecovery(false),
    signOut,
    mustChangePassword: !!user && profile.data?.id === user.id && profile.data.must_change_password,
    reload: () => profile.refetch(),
  }), [user, userId, profile, notice, recovery, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
