import { Link } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { PageTitle } from '../../components/ui'
import { moreItems } from '../../routes/nav'
import { useUser } from '../auth/AuthProvider'
import { useHeadedSubjects } from '../auth/useIsHead'

export default function MorePage() {
  const user = useUser()
  const isHead = useHeadedSubjects().length > 0
  return (
    <>
      <PageTitle title="More" />
      <ul className="grid gap-2 sm:grid-cols-2">
        {moreItems(user.role, isHead).map((item) => (
          <li key={item.to}>
            <Link to={item.to} viewTransition className="flex min-h-[3.25rem] items-center gap-3 rounded-xl bg-surface px-4 font-display text-base font-bold hover:bg-brand-soft">
              <Icon name={item.icon} className="h-5 w-5 text-brand-text" />{item.label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
