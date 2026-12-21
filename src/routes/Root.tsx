import { useLocation } from 'react-router-dom'
import { AppLayout, PublicFrame } from '../components/Layout'
import { Button, ErrorState, SkeletonList } from '../components/ui'
import { UpdateBanner } from '../components/UpdateBanner'
import { useAuth } from '../features/auth/AuthProvider'
import { ResetPage } from '../features/auth/ResetPage'
import { SignInPage } from '../features/auth/SignInPage'
import { OfflineProvider } from '../features/offline/OfflineProvider'
import { SyncProvider } from '../features/offline/SyncProvider'

export function Root() {
  return (
    <>
      <Screen />
      <UpdateBanner />
    </>
  )
}

function Screen() {
  const { user, loading, loadError, retry, recovery, signOut, mustChangePassword } = useAuth()
  const { pathname } = useLocation()

  if (recovery || pathname === '/reset') return <PublicFrame><ResetPage /></PublicFrame>
  if (loading) return <PublicFrame><SkeletonList /></PublicFrame>
  if (loadError) {
    return (
      <PublicFrame>
        <ErrorState error={loadError} onRetry={retry} />
        <Button variant="quiet" className="mt-2" onClick={() => void signOut()}>Sign out</Button>
      </PublicFrame>
    )
  }
  if (!user) return <PublicFrame><SignInPage /></PublicFrame>
  if (mustChangePassword) return <PublicFrame><ResetPage first /></PublicFrame>
  return (
    <OfflineProvider key={user.id}>
      <SyncProvider>
        <AppLayout />
      </SyncProvider>
    </OfflineProvider>
  )
}
