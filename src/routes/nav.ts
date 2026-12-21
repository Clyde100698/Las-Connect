import type { IconName } from '../components/Icon'
import type { Role } from '../lib/types'

export interface NavItem {
  to: string
  label: string
  icon: IconName
}

const home: NavItem = { to: '/', label: 'Home', icon: 'home' }
const library: NavItem = { to: '/library', label: 'Library', icon: 'library' }
const create: NavItem = { to: '/create', label: 'Create', icon: 'create' }
const classes: NavItem = { to: '/classes', label: 'Classes', icon: 'classes' }
const review: NavItem = { to: '/review', label: 'Approve', icon: 'review' }
const lessons: NavItem = { ...review, label: 'Lessons' }
const submissions: NavItem = { to: '/submissions', label: 'Answers', icon: 'submissions' }
const work: NavItem = { to: '/my-work', label: 'My Work', icon: 'work' }
const offline: NavItem = { to: '/offline', label: 'Offline', icon: 'offline' }
const school: NavItem = { to: '/school', label: 'School', icon: 'school' }
const users: NavItem = { to: '/users', label: 'Users', icon: 'users' }
const reports: NavItem = { to: '/reports', label: 'Reports', icon: 'reports' }
const more: NavItem = { to: '/more', label: 'More', icon: 'more' }

/** Side rail on desktop. Subject heads also get Approve. Administrators run the school and do not teach. */
export function navFor(role: Role, isHead: boolean): NavItem[] {
  if (role === 'learner') return [home, library, work, offline]
  if (role === 'teacher') return [home, classes, submissions, create, ...(isHead ? [review] : []), library]
  return [home, lessons, school, users, library, reports]
}

/** Bottom tabs on phones: five at most. The rest are on the More screen. */
export function phoneTabs(role: Role): NavItem[] {
  if (role === 'learner') return [home, library, work, offline]
  if (role === 'teacher') return [home, classes, submissions, create, more]
  return [home, lessons, school, users, more]
}

export function moreItems(role: Role, isHead: boolean): NavItem[] {
  const tabs = new Set(phoneTabs(role).map((t) => t.to))
  return navFor(role, isHead).filter((i) => !tabs.has(i.to))
}
