import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './ui'

const HOUR = 60 * 60 * 1000

export function UpdateBanner() {
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // An installed app can stay open for days, so look for a new version now and then.
      if (registration) setInterval(() => { if (navigator.onLine) registration.update().catch(() => undefined) }, HOUR)
    },
  })
  if (!needRefresh) return null
  return (
    <div role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md flex-wrap items-center justify-between gap-3 rise rounded-2xl bg-surface p-4 shadow-xl ring-2 ring-gold md:bottom-6">
      <p className="font-medium">A new version is available.</p>
      <div className="flex gap-2">
        <Button variant="quiet" onClick={() => setNeedRefresh(false)}>Later</Button>
        <Button onClick={() => void updateServiceWorker(true)}>Reload</Button>
      </div>
    </div>
  )
}
