import { useQuery } from '@tanstack/react-query'
import type { Band } from '../../components/Cloth'
import { myBands, myLearning } from '../../lib/api'
import { useUser } from '../auth/AuthProvider'

/** The learner's cloth: one band for each published sheet of this section they have sent. */
export function useCloth() {
  const user = useUser()
  const learner = user.role === 'learner' && !!user.section
  const learning = useQuery({ queryKey: ['submissions', 'learning'], queryFn: myLearning, enabled: learner })
  const sent = useQuery({ queryKey: ['submissions', 'bands'], queryFn: () => myBands(user.id), enabled: learner })
  const color = new Map((learning.data ?? []).map((s) => [s.subject_id, s.color]))
  // Work from earlier grades stays in My Work. This cloth is for the subjects of the current section.
  const bands: Band[] = (sent.data ?? []).filter((b) => color.has(b.subject_id)).map((b) => ({ id: b.las_id, color: color.get(b.subject_id) ?? 'forest' }))
  return {
    learning,
    bands,
    total: (learning.data ?? []).reduce((n, s) => n + s.published, 0),
    done: (learning.data ?? []).reduce((n, s) => n + s.submitted, 0),
    ready: !!learning.data && !!sent.data,
  }
}
