import { Link } from 'react-router-dom'
import { useUser } from '../auth/AuthProvider'
import { useSchoolYear } from '../../lib/useSchoolYear'

export function SchoolYearLine({ className = '' }: { className?: string }) {
  const { year, now, known } = useSchoolYear()
  const admin = useUser().role === 'admin'
  return <p className={`flex flex-wrap items-center gap-x-4 ${admin ? 'min-h-[2.75rem]' : 'min-h-[1.5rem]'} ${className}`}>{known && <span><abbr title="School year" className="no-underline">SY</abbr> {year}{now && `, ${now.text}`}</span>}{known && admin && <Link to="/school?tab=year" className="inline-flex min-h-[2.75rem] items-center font-semibold underline decoration-2 underline-offset-4">School years</Link>}</p>
}
