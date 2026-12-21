import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { PAGE_SIZE } from './api'

/** A "Load more" list, PAGE_SIZE rows at a time. */
export function usePaged<T extends { id: string }>(key: readonly unknown[], load: (page: number) => Promise<T[]>, enabled = true) {
  return useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.length < PAGE_SIZE ? undefined : all.length),
    // Rows can shift between pages when something new arrives, so drop repeats.
    select: (data) => [...new Map(data.pages.flat().map((row) => [row.id, row])).values()],
    placeholderData: keepPreviousData,
    enabled,
  })
}
