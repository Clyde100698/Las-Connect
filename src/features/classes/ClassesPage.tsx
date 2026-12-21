import { useQuery } from '@tanstack/react-query'
import { EmptyState, FilterSelect, PageTitle, QueryView } from '../../components/ui'
import { myClasses, myClassesOf } from '../../lib/api'
import { yearOptions } from '../../lib/labels'
import { useFilters } from '../../lib/useFilters'
import { useSchoolYear } from '../../lib/useSchoolYear'
import { ClassGrid } from './ClassGrid'

export default function ClassesPage() {
  const { get, set } = useFilters()
  const { years } = useSchoolYear()
  const year = get('year')
  const query = useQuery({ queryKey: ['submissions', 'classes', ...(year ? [year] : [])], queryFn: () => (year ? myClassesOf(year) : myClasses()) })
  return (
    <>
      <PageTitle title="Classes" intro={year ? `The classes you teach in ${year}.` : 'The classes you teach this school year.'}>
        {years.length > 1 && <FilterSelect label="School year" value={year} onChange={(v) => set({ year: v })} options={yearOptions(years)} />}
      </PageTitle>
      <QueryView query={query}>
        {(list) => list.length ? <ClassGrid classes={list} /> : (
          <EmptyState title={year ? `You have no classes in ${year}.` : 'You have no classes yet.'}>The school administrator assigns teachers to classes.</EmptyState>
        )}
      </QueryView>
    </>
  )
}
