import { useRef } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import clsx from 'clsx'
import { hiddenSegments, type HiddenParts } from '@/lib/hidden'
import { usePrivacy } from '@/lib/privacy'

/** Dream text while hidden text is shown: each part on a faint wash so you can see what a reader won't. */
export function HiddenText({ text, parts }: { text: string; parts: HiddenParts }) {
  return (
    <>
      {hiddenSegments(text).map((s, i) => {
        if (s.part == null) return <span key={i}>{s.text}</span>
        const body = parts[s.part]
        return body == null ? null : <span key={i} className="hidden-part-shown">{body}</span>
      })}
    </>
  )
}

/**
 * One tap each way: show every hidden part (passcode first), or hide them all again. Not there while
 * Settings' master switch is on: that switch is what hides them then.
 */
export function HiddenToggle({ className, compact }: { className?: string; compact?: boolean }) {
  const { shown, always, show, hide } = usePrivacy()
  if (always) return null
  const label = shown ? 'Hide hidden text' : 'Show hidden text'
  return (
    <button
      type="button"
      className={clsx(compact ? 'btn btn-icon' : 'btn', shown && 'text-accent', className)}
      onClick={shown ? hide : show}
      aria-pressed={shown}
      aria-label={label}
      title={label}
    >
      {shown ? <EyeOff size={compact ? 18 : 16} /> : <Eye size={compact ? 18 : 16} />}
      {!compact && (shown ? 'Hide' : 'Show hidden')}
    </button>
  )
}

const HOLD_MS = 700

/**
 * The unmarked way to show hidden text: press and hold. Spread on an element (a dream's date, a
 * page heading), it asks for the passcode after a long press; nothing on screen points to it.
 */
export function useHoldToShow() {
  const { shown, show } = usePrivacy()
  const timer = useRef<number | null>(null)
  const cancel = () => {
    if (timer.current != null) window.clearTimeout(timer.current)
    timer.current = null
  }
  return {
    onPointerDown: () => {
      cancel()
      if (!shown) timer.current = window.setTimeout(() => { timer.current = null; show() }, HOLD_MS)
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    style: { WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' } as const,
  }
}
