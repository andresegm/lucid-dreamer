import { describe, expect, it } from 'vitest'
import { likelyDuplicates, pairKey } from './tagDuplicates'
import type { Tag } from './types'

const tag = (id: string, name: string, dream_count: number): Tag => ({ id, name, color: null, dream_count })

describe('likelyDuplicates', () => {
  const tags = [
    tag('1', 'false awakening', 50), tag('2', 'False Awakenings', 1),
    tag('3', 'beach', 66), tag('4', 'beaches', 2),
    tag('5', 'boss', 3), tag('6', 'stories', 1), tag('7', 'story', 4),
    tag('8', 'Diego', 86),
  ]

  it('pairs case and plural variants, merging into the more used name', () => {
    const pairs = likelyDuplicates(tags).map((p) => `${p.from.name} → ${p.into.name}`)
    expect(pairs).toEqual(['beaches → beach', 'False Awakenings → false awakening', 'stories → story'])
  })

  it('leaves a word ending in -ss alone', () => {
    expect(likelyDuplicates([tag('5', 'boss', 3), tag('9', 'bos', 1)])).toEqual([])
  })

  it('skips pairs marked as not the same', () => {
    const dismissed = new Set([pairKey(tags[3], tags[2])])
    expect(likelyDuplicates(tags, dismissed).some((p) => p.from.name === 'beaches')).toBe(false)
  })
})
