import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router-dom'
import { useAuth, useUser } from '../features/auth/AuthProvider'
import { useHeadedSubjects } from '../features/auth/useIsHead'
import { useSync } from '../features/offline/SyncProvider'
import { DISCLAIMER, ROLE_LABEL, SCHOOL } from '../lib/labels'
import { useOnline } from '../lib/online'
import { sectionName } from '../lib/school'
import { weave } from '../lib/weave'
import { navFor, phoneTabs, type NavItem } from '../routes/nav'
import { useFeedback } from './feedback'
import { Icon } from './Icon'
import { SkeletonList } from './ui'

const Finder = lazy(() => import('./Finder').then((m) => ({ default: m.Finder })))

export function Brand({ className = '' }: { className?: string }) {
  return (
    <span className={`flex items-center gap-3 ${className}`}>
      <img src="/icons/logo-96.png" width={40} height={40} alt={`${SCHOOL} seal`} className="h-10 w-10 shrink-0" />
      <span className="font-display text-lg font-extrabold leading-[0.95] tracking-tight whitespace-nowrap">LAS<br />CONNECT</span>
    </span>
  )
}

export function OfflineBanner() {
  if (useOnline()) return null
  return (
    <p role="status" className="bg-[#f57c00] px-4 py-2 text-center font-bold text-black">
      You are offline. Saved files and drafts still work.
    </p>
  )
}

export function Footer({ className = '' }: { className?: string }) {
  return <footer className={`px-4 py-4 text-center text-sm text-muted ${className}`}>{DISCLAIMER}</footer>
}

/** A strip of school cloth: green and gold. */
export function Selvedge({ className = 'h-2' }: { className?: string }) {
  return <div aria-hidden="true" className={className} style={{ backgroundColor: '#0c5434', backgroundImage: weave('forest', 'selvedge'), backgroundSize: '72px' }} />
}

/** Frame for screens before sign-in. */
export function PublicFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <header className="relative overflow-hidden bg-loom text-white" style={{ backgroundImage: weave('forest', 'welcome'), backgroundSize: '190px' }}>
        <div className="flex items-center gap-4 px-4 py-3 lg:absolute lg:inset-x-12 lg:bottom-12 lg:block lg:p-0">
          <div className="stitched flex items-center gap-4 rounded-xl bg-loom p-3 lg:block lg:max-w-md lg:p-8">
            <img src="/icons/icon-192.png" width={144} height={144} alt={`${SCHOOL} seal`} className="h-12 w-12 lg:h-24 lg:w-24" />
            <div>
              <p className="font-display text-2xl font-black leading-[0.9] tracking-tight lg:mt-6 lg:text-6xl">LAS<br />CONNECT</p>
              <p className="mt-1 text-sm text-white/90 lg:mt-4 lg:text-lg">{SCHOOL}</p>
            </div>
          </div>
        </div>
      </header>
      <div className="flex flex-1 flex-col">
        <OfflineBanner />
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-5">{children}</main>
        <Footer />
      </div>
    </div>
  )
}

export function AppLayout() {
  const user = useUser()
  const { signOut } = useAuth()
  const { items } = useSync()
  const { confirm } = useFeedback()
  const isHead = useHeadedSubjects().length > 0
  const [finding, setFinding] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setFinding(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const leave = async () => {
    const ok = items.length === 0 || (await confirm({
      title: 'Sign out?',
      body: 'You have work that has not been sent yet. Signing out will keep it on this device until you sign in again.',
      confirm: 'Sign out',
    }))
    if (ok) await signOut()
  }

  const who = user.role === 'learner' && user.section ? sectionName(user.section) : ROLE_LABEL[user.role]
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">Skip to content</a>

      <aside className="no-print sticky top-0 hidden h-dvh flex-col bg-loom text-white lg:flex">
        <Selvedge className="h-2" />
        <Link to="/" className="mx-3 my-3 rounded-xl p-1"><Brand /></Link>
        <button type="button" onClick={() => setFinding(true)} className="mx-3 flex min-h-[2.75rem] items-center gap-3 rounded-xl bg-white/10 px-3 text-left text-white/90 hover:bg-white/20">
          <Icon name="search" /><span className="flex-1">Find</span><kbd className="font-sans text-sm text-white/75">Ctrl K</kbd>
        </button>
        <nav aria-label="Main" className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-3">
          {navFor(user.role, isHead).map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} viewTransition
              className={({ isActive }) => `flex min-h-[2.75rem] items-center gap-3 rounded-xl px-3 font-display text-base font-semibold ${isActive ? 'bg-gold text-[#14210f]' : 'text-white/90 hover:bg-white/10'}`}>
              <Icon name={item.icon} />{item.label}
            </NavLink>
          ))}
        </nav>
        <div className="m-3 flex items-center gap-1 rounded-xl bg-white/10 p-2 pl-3">
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-semibold">{user.full_name || 'No name'}</p>
            <p className="truncate text-sm text-white/80">{who}</p>
          </div>
          <SignOutButton onClick={() => void leave()} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="no-print bg-loom text-white lg:hidden">
          <div className="flex items-center gap-2 px-3 py-1.5">
            <Link to="/" className="shrink-0"><Brand /></Link>
            <div className="ml-auto min-w-0 text-right leading-tight">
              <p className="truncate font-semibold">{user.full_name || 'No name'}</p>
              <p className="truncate text-sm text-white/85">{who}</p>
            </div>
            <button type="button" onClick={() => setFinding(true)} aria-label="Find" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-white/15"><Icon name="search" /></button>
            <SignOutButton onClick={() => void leave()} />
          </div>
          <Selvedge className="h-1" />
        </header>
        <OfflineBanner />
        {/* Full height from the start, so the footer does not jump when the content arrives. */}
        <main id="main" className="mx-auto min-h-dvh w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 lg:py-6">
          <Suspense fallback={<SkeletonList />}><Outlet /></Suspense>
        </main>
        <Footer className="max-lg:pb-24" />
      </div>

      <nav aria-label="Main" className="no-print fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex rounded-2xl bg-loom p-1 text-white shadow-2xl ring-1 ring-white/15 lg:hidden">
        {phoneTabs(user.role).map((item) => <PhoneTab key={item.to} item={item} />)}
      </nav>
      {finding && <Suspense fallback={null}><Finder onClose={() => setFinding(false)} /></Suspense>}
      <ScrollRestoration />
    </div>
  )
}

function SignOutButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Sign out" title="Sign out" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-white/15">
      <Icon name="signout" />
    </button>
  )
}

function PhoneTab({ item }: { item: NavItem }) {
  return (
    <NavLink to={item.to} end={item.to === '/'} viewTransition
      className={({ isActive }) => `flex min-h-[3rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 font-display text-[0.8125rem] font-semibold ${isActive ? 'bg-gold text-[#14210f]' : 'text-white/90'}`}>
      <Icon name={item.icon} className="h-5 w-5" />
      <span className="max-w-full truncate">{item.label}</span>
    </NavLink>
  )
}
