/** The text of a journal file, read on this device. Word documents are unzipped here too, so nothing is uploaded to read one. */

const MAX_BYTES = 25 * 1024 * 1024

export async function readJournalFile(file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error('That file is over 25 MB. Save the text without its pictures and try again.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const name = file.name.toLowerCase()
  if (name.endsWith('.docx')) return docxText(bytes)
  if (/\.(xlsx?|xlsm|xlsb|ods|numbers)$/.test(name)) {
    throw new Error(`${name.slice(name.lastIndexOf('.'))} files can’t be read here. Save it as .csv and choose that, or copy the cells and paste them below.`)
  }
  if (/\.(pdf|doc|rtf|rtfd|odt|pages|zip)$/.test(name)) {
    throw new Error(`${name.slice(name.lastIndexOf('.'))} files can’t be read here. Open it, copy everything, and paste it below.`)
  }
  return decode(bytes)
}

/** UTF-8, or what older Windows programs save. */
export function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

const UNREADABLE = 'That Word document couldn’t be read. Open it, copy everything, and paste it below.'

export async function docxText(bytes: Uint8Array): Promise<string> {
  const xml = await unzipOne(bytes, 'word/document.xml').catch(() => null)
  if (xml == null) throw new Error(UNREADABLE)
  return xml
    .split(/<\/w:p>/)
    .map((p) => Array.from(p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(br|cr|tab)(?: [^>]*)?\/>/g), (m) => (m[2] ? (m[2] === 'tab' ? '\t' : '\n') : unescapeXml(m[1]))).join(''))
    .join('\n')
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }

function unescapeXml(s: string): string {
  return s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex: string, dec: string, name: string) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : ENTITIES[name] ?? all)
}

/** One file out of a zip, by way of the directory at its end. */
async function unzipOne(bytes: Uint8Array, want: string): Promise<string | null> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = bytes.length - 22
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) return null
  let at = v.getUint32(end + 16, true)
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    if (v.getUint32(at, true) !== 0x02014b50) return null
    const nameLen = v.getUint16(at + 28, true)
    if (new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen)) === want) {
      const method = v.getUint16(at + 10, true)
      const size = v.getUint32(at + 20, true)
      const local = v.getUint32(at + 42, true)
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
      const data = bytes.slice(start, start + size)
      if (method === 0) return new TextDecoder().decode(data)
      if (method !== 8) return null
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
    }
    at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true)
  }
  return null
}
