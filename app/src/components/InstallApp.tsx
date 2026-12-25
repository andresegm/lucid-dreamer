import { Smartphone } from 'lucide-react'
import { install, useInstallState } from '@/lib/install'

/** How to put Lucid on this device's home screen, or the browser's own button when it offers one. */
export function InstallApp() {
  const state = useInstallState()
  if (state === 'installed') return <p className="text-sm text-muted">This device already has Lucid installed.</p>
  if (state === 'offered') {
    return (
      <button type="button" className="btn" onClick={() => void install()}>
        <Smartphone size={16} /> Add to home screen
      </button>
    )
  }
  if (state === 'ios') return <p className="text-sm text-muted">In Safari: tap Share, then <b>Add to Home Screen</b>.</p>
  if (state === 'android') return <p className="text-sm text-muted">In Chrome: open the menu, then tap <b>Add to Home screen</b>.</p>
  return <p className="text-sm text-muted">Open Lucid in Chrome or Edge, then choose <b>Install app</b> in the browser menu.</p>
}
