import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { deleteAccount } from '@/lib/account'
import { useAuth } from '@/lib/auth'
import { Spinner } from '@/components/ui'

export function DeleteAccount() {
  const { session, email } = useAuth()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !session || !email) return
    setBusy(true)
    setError(null)
    const problem = await deleteAccount(session.user.id, email, password)
    if (!problem) return // the page is reloading
    setBusy(false)
    setError(problem)
  }

  function close() {
    setOpen(false)
    setPassword('')
    setError(null)
  }

  return (
    <section className="card mb-4" id="delete-account">
      <h2 className="font-semibold mb-1">Delete account</h2>
      {!open ? (
        <>
          <p className="text-xs text-muted mb-4">Erases your journal and your account.</p>
          <button type="button" className="btn btn-danger" onClick={() => setOpen(true)}><Trash2 size={16} /> Delete my account</button>
        </>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="grid gap-3">
          <p className="text-sm leading-relaxed">
            This erases every dream, tag, sleep log and practice session in <span className="font-medium break-all">{email}</span>, and the account itself. It can’t be undone, and we can’t bring anything back.
          </p>
          <p className="text-sm text-muted">Want a copy? Use Export on this page first.</p>
          <label className="block">
            <span className="label">Your account password</span>
            <input className="input" type="password" required autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} />
          </label>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-danger" disabled={busy || !password}>{busy ? <Spinner /> : <Trash2 size={16} />} Delete everything</button>
            <button type="button" className="btn" onClick={close} disabled={busy}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  )
}
