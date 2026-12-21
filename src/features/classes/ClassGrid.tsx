import { Link } from 'react-router-dom'
import { Cover, FabricLabel } from '../../components/Cloth'
import { Badge } from '../../components/ui'
import { sectionName } from '../../lib/school'
import type { MyClass } from '../../lib/types'

export function ClassGrid({ classes }: { classes: MyClass[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {classes.map((c) => {
        const subject = { name: c.subject_name, short: c.short, color: c.color }
        return (
          <li key={c.id} className="group relative overflow-hidden rounded-xl bg-surface">
            <Cover subject={subject} seed={c.id} className="flex h-20 items-center p-2">
              <FabricLabel subject={subject}>
                <h3 className="text-lg font-bold leading-tight">{sectionName({ grade: c.grade, name: c.section_name })}</h3>
                <p className="text-sm leading-tight">{c.subject_name}</p>
              </FabricLabel>
            </Cover>
            <div className="flex min-h-[2.75rem] items-center justify-between gap-3 px-3 py-2">
              <Link to={`/classes/${c.id}`} viewTransition className="font-semibold after:absolute after:inset-0 group-hover:underline">
                {c.learners} {c.learners === 1 ? 'learner' : 'learners'}<span className="sr-only">, {sectionName({ grade: c.grade, name: c.section_name })} {c.subject_name}</span>
              </Link>
              <Badge label={c.waiting ? `${c.waiting} to check` : 'All checked'} tone={c.waiting ? 'warn' : 'ok'} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
