import { describe, expect, it } from 'vitest'
import { deflateRawSync } from 'node:zlib'
import { parseJournal } from './impex'
import { decode, docxText, readJournalFile } from './journalFile'

const txt = (s: string, order?: 'mdy' | 'dmy', fallback: 'mdy' | 'dmy' = 'mdy') => parseJournal('journal.txt', s, order, fallback)
const dates = (s: string, fallback: 'mdy' | 'dmy' = 'mdy') => txt(s, undefined, fallback).rows.map((r) => r.date)

describe('plain text journals', () => {
  it('splits entries on a leading date, however it is written', () => {
    const heads = ['March 4, 2021', 'Thursday, March 4th, 2021', '4 March 2021', 'Thu 4 Mar 2021', '2021-03-04', '## 2021-03-04', '**March 4, 2021**',
      '- 4 Mar 2021:', 'Date: 2021/03/04', '4 de marzo de 2021', 'jueves, 4 de marzo de 2021', '4. März 2021', '04.03.2021', '[2021-03-04, 7:12:33]', 'March 4, 2021 at 7:12 AM', '04-Mar-2021']
    for (const h of heads) expect([h, dates(`${h}\nI was flying over the bay.`)]).toEqual([h, ['2021-03-04']])
  })

  it('takes the title from the date line, or from a short line standing alone', () => {
    const { rows } = txt('3/14/2021 - The flooded library\nBooks floating everywhere.\n\n3/15/2021\n\nOld school\n\nLate for an exam.\nThe hall kept growing.\n\n3/16/2021 I was at the beach.\nThen it was night.')
    expect(rows.map((r) => [r.title, r.description])).toEqual([
      ['The flooded library', 'Books floating everywhere.'],
      ['Old school', 'Late for an exam.\nThe hall kept growing.'],
      ['I was at the beach.', 'I was at the beach.\nThen it was night.'],
    ])
  })

  it('keeps a one-line fragment as the dream', () => {
    expect(txt('3/14/2021 falling off a bridge').rows[0]).toMatchObject({ title: 'falling off a bridge', description: 'falling off a bridge' })
  })

  it('reads tags and lucidity only where they are labelled', () => {
    const { rows } = txt('2021-03-04 Flying (lucid)\nOver the bay.\nTags: beach, Ana\n\n2021-03-05 Hall (non-lucid)\nNot lucid at all, sadly.\n#school #exam')
    expect(rows[0]).toMatchObject({ title: 'Flying', lucidity: 'lucid', tagNames: ['beach', 'Ana'], description: 'Over the bay.' })
    expect(rows[1]).toMatchObject({ title: 'Hall', lucidity: 'non-lucid', tagNames: ['school', 'exam'] })
  })

  it('lets one unmistakable date settle the order for the file', () => {
    const r = txt('03/04/2021\nOne.\n\n25/04/2021\nTwo.')
    expect(r.ambiguous).toBe(false)
    expect(r.rows.map((x) => x.date)).toEqual(['2021-04-03', '2021-04-25'])
  })

  it('asks when nothing settles it, and follows the answer', () => {
    const s = '03/04/2021\nOne.\n\n05/06/21\nTwo.'
    expect(txt(s)).toMatchObject({ ambiguous: true, order: 'mdy' })
    expect(dates(s, 'dmy')).toEqual(['2021-04-03', '2021-06-05'])
    expect(txt(s, 'dmy').rows.map((r) => r.date)).toEqual(['2021-04-03', '2021-06-05'])
  })

  it('does not split on numbers, times or impossible dates inside a dream', () => {
    const { rows } = txt('2021-03-04\nThe clock said 3:14.\n14 men walked in.\n13/13/2021 was on the wall\nMay 2021 again.')
    expect(rows).toHaveLength(1)
  })

  it('reports text above the first date, and finds nothing in undated text', () => {
    expect(txt('My dreams\n\n2021-03-04\nBeach.').before).toBe('My dreams')
    expect(txt('I went on a date, then flew home.').rows).toEqual([])
  })
})

describe('files from other apps', () => {
  it('reads spreadsheets with other column names and separators', () => {
    const { rows } = parseJournal('d.csv', 'Night;Name;Dream;Lucid?;Labels\n25/12/2020;Snow;"Snow; then sea";yes;winter,sea\n;x;no date;no;', undefined, 'mdy')
    expect(rows).toEqual([expect.objectContaining({ date: '2020-12-25', title: 'Snow', description: 'Snow; then sea', lucidity: 'lucid', tagNames: ['winter', 'sea'] })])
  })

  it('counts rows without a date instead of dropping them silently', () => {
    expect(parseJournal('d.csv', 'date,dream\n,lost\n2020-01-02,kept').undated).toBe(1)
  })

  it('reads a spreadsheet with no header', () => {
    expect(parseJournal('d.csv', '2020-01-02,A long walk').rows[0]).toMatchObject({ date: '2020-01-02', description: 'A long walk' })
  })

  it('reads cells pasted from a spreadsheet, line breaks and all', () => {
    const { rows } = parseJournal('', 'Date\tTitle\tDream\n3/14/2021\tStairs\t"Up, and up.\n\nThen ""down""."\n2021-03-20\tSea\tFlat water')
    expect(rows.map((r) => [r.date, r.title, r.description])).toEqual([['2021-03-14', 'Stairs', 'Up, and up.\n\nThen "down".'], ['2021-03-20', 'Sea', 'Flat water']])
    expect(parseJournal('', '3/14/2021\tStairs\tUp and up\n3/20/2021\tSea\tFlat water').rows.map((r) => r.date)).toEqual(['2021-03-14', '2021-03-20'])
  })

  it('reads a JSON journal with timestamps, using the day where it was written', () => {
    const json = JSON.stringify({ metadata: {}, entries: [{ creationDate: '2021-03-05T03:30:00Z', timeZone: 'America/New_York', text: '# Stairs\n\nThey never ended\\.', tags: ['stairs'], starred: true }] })
    expect(parseJournal('Journal.json', json).rows[0]).toMatchObject({ date: '2021-03-04', title: 'Stairs', description: 'They never ended.', tagNames: ['stairs'], favorite: true })
  })

  it('says so when a JSON file is broken', () => {
    expect(() => parseJournal('x.json', '{"a":')).toThrow(/damaged/)
  })
})

describe('Lucid exports still come back whole', () => {
  it('.json with hidden parts', () => {
    const d = { date: '2024-05-01', title: 'T', description: 'a ⟦hidden 1⟧ b', lucidity: 'semi-lucid', induction_method: 'MILD', induction_notes: 'n', wbtb: true, entry_type: 'dream', favorite: true, tags: [{ name: 'x' }], hidden: { 1: 'secret' } }
    const { tags: _t, ...rest } = d
    void _t
    expect(parseJournal('b.json', JSON.stringify({ app: 'Lucid', dreams: [d] })).rows).toEqual([{ ...rest, tagNames: ['x'] }])
  })

  it('.csv with commas, quotes and line breaks', () => {
    const csv = 'date,title,lucidity,induction_method,induction_notes,wbtb,entry_type,favorite,tags,description\n"2024-05-01","A ""b""","lucid","WILD","","true","note","false","x; y","one, two\nthree"'
    expect(parseJournal('b.csv', csv).rows[0]).toMatchObject({ title: 'A "b"', lucidity: 'lucid', wbtb: true, entry_type: 'note', favorite: false, tagNames: ['x', 'y'], description: 'one, two\nthree' })
  })

  it('.txt, day first', () => {
    const t = `03.04.2024  |  Sea  (lucid · MILD) ★\nTags: a, b\n\nWaves.\n\n${'-'.repeat(70)}\n\n04.04.2024  |  Plan  (Note)\n\nSleep early.\n\n${'-'.repeat(70)}\n`
    expect(txt(t).rows).toEqual([
      expect.objectContaining({ date: '2024-04-03', title: 'Sea', lucidity: 'lucid', induction_method: 'MILD', favorite: true, tagNames: ['a', 'b'], description: 'Waves.' }),
      expect.objectContaining({ date: '2024-04-04', entry_type: 'note', description: 'Sleep early.' }),
    ])
  })
})

/** The smallest zip Word would open: one deflated file and its directory entry. */
function zip(name: string, body: string): Uint8Array {
  const data = deflateRawSync(Buffer.from(body))
  const n = Buffer.from(name)
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(n.length, 26)
  const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt16LE(n.length, 28)
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + n.length + data.length, 16)
  return new Uint8Array(Buffer.concat([local, n, data, dir, n, end]))
}

describe('reading the file', () => {
  it('says what to do with an Excel file', async () => {
    await expect(readJournalFile(new File(['PK'], 'Dreams 2020.XLSX'))).rejects.toThrow('.xlsx files can’t be read here. Save it as .csv')
  })

  it('takes the paragraphs out of a Word document', async () => {
    const xml = '<w:document><w:body><w:p><w:r><w:t>March 4, 2021</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Tom &amp; </w:t></w:r><w:r><w:t>I flew.</w:t></w:r></w:p></w:body></w:document>'
    const text = await docxText(zip('word/document.xml', xml))
    expect(txt(text).rows[0]).toMatchObject({ date: '2021-03-04', description: 'Tom & I flew.' })
  })

  it('explains a Word document it cannot read', async () => {
    await expect(docxText(new Uint8Array([1, 2, 3]))).rejects.toThrow(/paste it/)
  })

  it('keeps accents from older Windows files', () => {
    expect(decode(new Uint8Array([0x73, 0x75, 0x65, 0xf1, 0x6f]))).toBe('sueño')
  })
})
