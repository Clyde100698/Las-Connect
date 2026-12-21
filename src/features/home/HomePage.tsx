import { usePageTitle } from '../../components/ui'
import { useUser } from '../auth/AuthProvider'
import { InstallCard } from './InstallCard'
import { LearnerHome } from './LearnerHome'
import { AdminHome, TeacherHome } from './StaffHome'

export function HomePage() {
  const user = useUser()
  usePageTitle('Home')
  const first = user.first_name || user.full_name
  const greeting = first ? `Hello, ${first}` : 'Hello'
  const Home = user.role === 'learner' ? LearnerHome : user.role === 'teacher' ? TeacherHome : AdminHome
  return (
    <>
      <Home greeting={greeting} />
      <InstallCard />
    </>
  )
}
