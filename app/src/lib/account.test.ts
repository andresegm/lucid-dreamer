import { describe, expect, it } from 'vitest'
import { isAccountKey } from './account'

const me = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'

describe('isAccountKey', () => {
  it('covers drafts, unsent dreams, practice, settings and the sign-in', () => {
    for (const k of [`ldj.draft.new.${me}`, `ldj.draft.edit.${me}.abc`, `ldj.outbox.${me}`, `ldj.practice.${me}`, 'ldj.settings.v1', 'ldj.tags.notDuplicates', 'sb-abc-auth-token']) {
      expect(isAccountKey(k, me), k).toBe(true)
    }
  })
  it('leaves another account and other sites’ keys alone', () => {
    for (const k of [`ldj.draft.new.${other}`, `ldj.outbox.${other}`, 'ldj.recallTips.open', `something.${me}`]) {
      expect(isAccountKey(k, me), k).toBe(false)
    }
  })
})
