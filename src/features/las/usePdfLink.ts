import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { signedUrl } from '../../lib/api'
import type { DownloadRecord, Las } from '../../lib/types'

const FIFTY_MINUTES = 50 * 60 * 1000

/** An address for a saved PDF. Kept for a minute after leaving so a tab that just opened can finish loading. */
export function useObjectUrl(blob: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob) return
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => {
      setUrl(null)
      setTimeout(() => URL.revokeObjectURL(next), 60_000)
    }
  }, [blob])
  return url
}

/**
 * Link for a PDF LAS: the saved copy if it is current, otherwise a signed URL.
 * It is ready before the tap, because phones block new tabs that open after waiting for the network.
 */
export function usePdfLink(las: Las | undefined, saved: DownloadRecord | undefined, fromServer: boolean) {
  const useSaved = !!saved?.blob && (!fromServer || saved.las.version >= (las?.version ?? 0))
  const local = useObjectUrl(useSaved ? saved?.blob : undefined)
  const path = las?.kind === 'pdf' ? las.file_path : null
  const remote = useQuery({
    queryKey: ['signed-url', path],
    queryFn: () => signedUrl(path as string),
    enabled: !!path && !useSaved,
    staleTime: FIFTY_MINUTES,
    gcTime: FIFTY_MINUTES,
    refetchInterval: FIFTY_MINUTES,
  })
  if (useSaved) return { open: local, download: local, error: null, retry: () => undefined }
  const filename = encodeURIComponent(`${las?.title ?? 'LAS'}.pdf`)
  return {
    open: remote.data ?? null,
    download: remote.data ? `${remote.data}&download=${filename}` : null,
    error: remote.data ? null : remote.error,
    retry: () => void remote.refetch(),
  }
}
