import { Eye, EyeOff, Lock } from 'lucide-react'
import clsx from 'clsx'
import { hiddenSegments, type HiddenParts } from '@/lib/hidden'
import { usePrivacy } from '@/lib/privacy'

/** Dream text with each hidden part as a chip, or, while shown, as its text on a faint wash. */
export function HiddenText({ text, parts }: { text: string; parts: HiddenParts | null }) {
  const { show } = usePrivacy()
  return (
    <>
      {hiddenSegments(text).map((s, i) => {
        if (s.part == null) return <span key={i}>{s.text}</span>
        const body = parts?.[s.part]
        if (body != null) return <span key={i} className="hidden-part-shown">{body}</span>
        return (
          <button key={i} type="button" className="hidden-part" onClick={parts ? undefined : show} title={parts ? 'This hidden part is missing' : 'Show hidden text'}>
            <Lock size={10} aria-hidden /> {parts ? 'missing' : 'hidden'}
          </button>
        )
      })}
    </>
  )
}

/** One tap each way: show every hidden part (passcode first), or hide them all again. */
export function HiddenToggle({ className, compact }: { className?: string; compact?: boolean }) {
  const { shown, show, hide } = usePrivacy()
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
