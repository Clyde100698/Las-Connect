import { useSearchParams } from 'react-router-dom'

/** Filters live in the address bar, so going back to a list keeps them and a view can be shared as a link. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  return {
    get: (key: string) => params.get(key) ?? '',
    set: (change: Record<string, string>) =>
      setParams((p) => {
        const next = new URLSearchParams(p)
        for (const [key, value] of Object.entries(change)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      }, { replace: true }),
    clear: () => setParams({}, { replace: true }),
    any: [...params.keys()].length > 0,
  }
}
