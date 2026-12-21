import { useSubjects } from '../../lib/useSubjects'
import { useUser } from './AuthProvider'

/** Subjects the signed-in teacher heads. Heads approve LAS in these subjects. */
export function useHeadedSubjects(): string[] {
  const user = useUser()
  const { subjects } = useSubjects()
  return user.role === 'teacher' ? subjects.filter((s) => s.head_id === user.id).map((s) => s.id) : []
}
