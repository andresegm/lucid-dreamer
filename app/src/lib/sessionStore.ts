/**
 * Where the sign-in is kept. A phone's browser can drop saved data while the page is open. The client then sends
 * requests as a visitor without telling the app, so every page fails while it still looks signed in. This keeps a copy
 * for as long as the page is open and saves it again. Signing out leaves a mark, so a tab left open can't undo it.
 */
const SIGNED_OUT = 'ldj.signedOut'
const isSession = (key: string) => key.endsWith('-auth-token')

type Disk = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function sessionStore(disk: () => Disk = () => window.localStorage): Disk {
  const kept = new Map<string, string>()
  const read = (key: string) => { try { return disk().getItem(key) } catch { return null } }
  const write = (key: string, value: string) => { try { disk().setItem(key, value) } catch { /* full, or blocked: the copy still works */ } }
  const drop = (key: string) => { try { disk().removeItem(key) } catch { /* blocked */ } }
  return {
    getItem(key) {
      const saved = read(key)
      if (saved !== null) {
        kept.set(key, saved)
        return saved
      }
      const copy = kept.get(key)
      if (copy === undefined) return null
      if (isSession(key) && read(SIGNED_OUT)) {
        kept.delete(key)
        return null
      }
      write(key, copy)
      return copy
    },
    setItem(key, value) {
      kept.set(key, value)
      if (isSession(key)) drop(SIGNED_OUT)
      write(key, value)
    },
    removeItem(key) {
      kept.delete(key)
      if (isSession(key)) write(SIGNED_OUT, '1')
      drop(key)
    },
  }
}
