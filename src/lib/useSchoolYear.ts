import { useQuery } from '@tanstack/react-query'
import { listTerms, listYears } from './api'
import { today } from './dates'
import { currentSchoolYear, termOn } from './school'

/** The current school year, or the given one, and where its terms stand today. */
export function useSchoolYear(of?: string) {
  const years = useQuery({ queryKey: ['years'], queryFn: listYears })
  const query = useQuery({ queryKey: ['terms'], queryFn: listTerms, staleTime: 600_000 })
  const known = !years.isPending
  const year = of ?? years.data?.find((y) => y.status === 'current')?.name ?? currentSchoolYear()
  const terms = (query.data ?? []).filter((t) => t.school_year === year)
  return { year, years: years.data ?? [], now: termOn(terms, today()), known, ready: known && !query.isPending, noDates: query.isSuccess && known && terms.length === 0 }
}
