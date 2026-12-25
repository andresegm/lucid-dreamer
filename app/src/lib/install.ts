import { useSyncExternalStore } from 'react'

type BeforeInstall = Event & { prompt: () => Promise<void> }

// The browser offers this once, soon after the page loads, so it is caught here and kept for whichever page asks
let offer: BeforeInstall | null = null
let installed = false
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    offer = e as BeforeInstall
    changed()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    offer = null
    changed()
  })
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export type InstallState = 'installed' | 'offered' | 'ios' | 'android' | 'other'

function state(): InstallState {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  if (installed || standalone) return 'installed'
  if (offer) return 'offered'
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return 'ios'
  return /android/i.test(navigator.userAgent) ? 'android' : 'other'
}

export const useInstallState = () => useSyncExternalStore(subscribe, state)

export async function install() {
  await offer?.prompt()
}
