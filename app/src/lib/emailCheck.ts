/** What to say about an email address that can't receive mail, or null if it looks fine. */
export function emailProblem(email: string): string | null {
  const parts = email.trim().split('@')
  const [name, domain] = parts
  if (parts.length !== 2 || !name || !domain || /\s/.test(email.trim())) return 'Enter a full email, like you@email.com.'
  const labels = domain.split('.')
  if (labels.length < 2 || labels.some((l) => !l)) return `Check the part after the @: “${domain}” isn’t complete.`
  if (name.startsWith('.') || name.endsWith('.') || name.includes('..')) return 'Check the dots before the @ in your email.'
  // No real ending has a digit in it, apart from the coded form of non-Latin ones
  const end = labels[labels.length - 1]
  if (/\d/.test(end) && !/^xn--/i.test(end)) return `Check the end of your email: it says “.${end}”.`
  return null
}
