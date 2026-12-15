import { formatLifespan, getPersonInitials as computeInitials } from './cardInitials'

export interface PersonDisplayLike {
  id?: string
  data?: Record<string, unknown>
  rels?: {
    parents?: string[]
    spouses?: string[]
    children?: string[]
  }
  to_add?: boolean
  _new_rel_data?: unknown
}

export type PersonTone = 'female' | 'male' | 'neutral'

export function isRealPerson(person: PersonDisplayLike): boolean {
  return !person.to_add && !person._new_rel_data
}

export function getPersonField(person: PersonDisplayLike, field: string): string {
  const value = person.data?.[field]
  return typeof value === 'string' ? value.trim() : ''
}

export function getPersonFirstName(person: PersonDisplayLike): string {
  return getPersonField(person, 'first name')
}

export function getPersonLastName(person: PersonDisplayLike): string {
  return getPersonField(person, 'last name')
}

export function getPersonFullName(person: PersonDisplayLike): string {
  return [getPersonFirstName(person), getPersonLastName(person)].filter(Boolean).join(' ')
}

export function getPersonInitials(person: PersonDisplayLike): string {
  return computeInitials(getPersonFirstName(person), getPersonLastName(person))
}

export function getPersonTone(person: PersonDisplayLike): PersonTone {
  const gender = getPersonField(person, 'gender').toUpperCase()
  if (gender === 'F') return 'female'
  if (gender === 'M') return 'male'
  return 'neutral'
}

export function getPersonAvatar(person: PersonDisplayLike, full = false): string {
  const avatar = getPersonField(person, 'avatar')
  if (!avatar) return ''
  return full ? avatar.replace('_thumb.webp', '_full.webp') : avatar
}

export function getPersonYear(value: string): string | null {
  const match = value.match(/(\d{4})/)
  return match ? match[1] : null
}

export function getPersonLifespan(person: PersonDisplayLike): string {
  return formatLifespan(getPersonField(person, 'birthday'), getPersonField(person, 'death date'))
}
