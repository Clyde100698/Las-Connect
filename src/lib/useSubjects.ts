import { useQuery } from '@tanstack/react-query'
import { listSubjects } from './api'
import type { Subject } from './types'

const NONE: Subject[] = []

/** All subjects. They change rarely, so they are kept for ten minutes. */
export function useSubjects() {
  const query = useQuery({ queryKey: ['subjects'], queryFn: listSubjects, staleTime: 600_000 })
  return { subjects: query.data ?? NONE, query }
}
