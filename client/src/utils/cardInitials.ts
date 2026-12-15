function firstLetter(value: string): string {
  for (const char of value) {
    if (/[\p{L}\p{N}]/u.test(char)) return char.toUpperCase()
  }
  return ''
}

/**
 * Derives compact, human-friendly initials for a person's circular card avatar.
 * Returns "?" when no usable letters are available (blank or placeholder text).
 */
export function getPersonInitials(firstName?: string, lastName?: string): string {
  const first = (firstName ?? '').trim()
  const last = (lastName ?? '').trim()

  const firstInitials = first
    .split(/\s+/)
    .map(firstLetter)
    .filter((letter) => letter.length > 0)
  const lastInitial = last ? firstLetter(last) : ''

  if (first && last && firstInitials.length > 0 && lastInitial) {
    return `${firstInitials[0]}${lastInitial}`
  }
  if (firstInitials.length >= 2) {
    return `${firstInitials[0]}${firstInitials[1]}`
  }
  if (firstInitials.length === 1) {
    return firstInitials[0]
  }
  if (lastInitial) {
    return lastInitial
  }
  return '?'
}

function extractYearOrText(value?: string): { text: string; hasYear: boolean } {
  const trimmed = (value ?? '').trim()
  if (!trimmed) return { text: '', hasYear: false }
  const yearMatch = trimmed.match(/\b(\d{4})\b/)
  if (yearMatch) return { text: yearMatch[1], hasYear: true }
  return { text: trimmed, hasYear: false }
}

/**
 * Formats a compact lifespan line for a person's card label.
 * Examples: "1948 – 2021", "* 1985", "† 2021".
 */
export function formatLifespan(birthday?: string, deathDate?: string): string {
  const birth = extractYearOrText(birthday)
  const death = extractYearOrText(deathDate)

  if (birth.text && death.text) {
    return `${birth.text} \u2013 ${death.text}`
  }
  if (birth.text) {
    return birth.hasYear ? `* ${birth.text}` : birth.text
  }
  if (death.text) {
    return `\u2020 ${death.text}`
  }
  return ''
}
