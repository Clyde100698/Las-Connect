import { useSyncExternalStore } from 'react'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
}

let installEvent: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const set = (e: InstallPromptEvent | null) => {
  installEvent = e
  listeners.forEach((l) => l())
}

// The browser fires this once, often before React has rendered, so listen as soon as the app loads.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  set(e as InstallPromptEvent)
})
window.addEventListener('appinstalled', () => set(null))

export function useInstallPrompt(): (() => void) | null {
  const event = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => installEvent,
  )
  return event && (() => void event.prompt().finally(() => set(null)))
}

export function isIosBrowser(): boolean {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios && !window.matchMedia('(display-mode: standalone)').matches
}
