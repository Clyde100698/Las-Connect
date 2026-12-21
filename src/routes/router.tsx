import { lazy, type ReactNode } from 'react'
import { createBrowserRouter, Link, useRouteError } from 'react-router-dom'
import { PublicFrame } from '../components/Layout'
import { Button, EmptyState } from '../components/ui'
import { useUser } from '../features/auth/AuthProvider'
import { JoinPage } from '../features/auth/JoinPage'
import { HomePage } from '../features/home/HomePage'
import { NOT_ALLOWED } from '../lib/labels'
import type { Role } from '../lib/types'
import { Root } from './Root'

const LibraryPage = lazy(() => import('../features/library/LibraryPage'))
const ReaderPage = lazy(() => import('../features/las/ReaderPage'))
const CreatePage = lazy(() => import('../features/las/CreatePage'))
const EditorPage = lazy(() => import('../features/las/EditorPage'))
const ReviewPage = lazy(() => import('../features/review/ReviewPage'))
const MyWorkPage = lazy(() => import('../features/submissions/MyWorkPage'))
const SubmissionsPage = lazy(() => import('../features/submissions/SubmissionsPage'))
const ClassesPage = lazy(() => import('../features/classes/ClassesPage'))
const ClassPage = lazy(() => import('../features/classes/ClassPage'))
const SchoolPage = lazy(() => import('../features/school/SchoolPage'))
const SectionPage = lazy(() => import('../features/school/SectionPage'))
const UsersPage = lazy(() => import('../features/users/UsersPage'))
const ReportsPage = lazy(() => import('../features/reports/ReportsPage'))
const OfflinePage = lazy(() => import('../features/offline/OfflinePage'))
const MorePage = lazy(() => import('../features/home/MorePage'))

/** Hides a screen from the wrong role. The database is what actually refuses the data. */
function Only({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const user = useUser()
  if (roles.includes(user.role)) return <>{children}</>
  return <EmptyState title={NOT_ALLOWED}><Link className="link" to="/">Go to Home</Link></EmptyState>
}

function Crash() {
  const error = useRouteError()
  // A screen that was not loaded yet cannot be fetched after an update or without a connection.
  const chunk = error instanceof Error && /import|module|fetch/i.test(error.message)
  return (
    <PublicFrame>
      <EmptyState title={chunk ? 'This screen could not be loaded.' : 'Something went wrong.'}>
        <p className="mb-4">Your saved files and unsent work are safe on this device.</p>
        <Button onClick={() => window.location.assign('/')}>Reload the app</Button>
      </EmptyState>
    </PublicFrame>
  )
}

const STAFF: Role[] = ['teacher', 'admin']
const TEACHER: Role[] = ['teacher']
const ADMIN: Role[] = ['admin']

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <Crash />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/reset', element: <HomePage /> },
      { path: '/join', element: <JoinPage /> },
      { path: '/library', element: <LibraryPage /> },
      { path: '/las/:id', element: <ReaderPage /> },
      { path: '/create', element: <Only roles={TEACHER}><CreatePage /></Only> },
      { path: '/create/:id', element: <Only roles={TEACHER}><EditorPage /></Only> },
      { path: '/review', element: <Only roles={STAFF}><ReviewPage /></Only> },
      { path: '/my-work', element: <Only roles={['learner']}><MyWorkPage /></Only> },
      { path: '/submissions', element: <Only roles={STAFF}><SubmissionsPage /></Only> },
      { path: '/classes', element: <Only roles={TEACHER}><ClassesPage /></Only> },
      { path: '/classes/:id', element: <Only roles={STAFF}><ClassPage /></Only> },
      { path: '/school', element: <Only roles={ADMIN}><SchoolPage /></Only> },
      { path: '/school/sections/:id', element: <Only roles={ADMIN}><SectionPage /></Only> },
      { path: '/users', element: <Only roles={ADMIN}><UsersPage /></Only> },
      { path: '/reports', element: <Only roles={ADMIN}><ReportsPage /></Only> },
      { path: '/more', element: <Only roles={STAFF}><MorePage /></Only> },
      { path: '/offline', element: <OfflinePage /> },
      { path: '*', element: <EmptyState title="Page not found."><Link className="link" to="/">Go to Home</Link></EmptyState> },
    ],
  },
])
