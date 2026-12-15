import { describe, expect, test } from 'bun:test'
import { formatLifespan, getPersonInitials } from '../client/src/utils/cardInitials'

describe('getPersonInitials', () => {
  test('uses first and last name initials when both are present', () => {
    expect(getPersonInitials('Alex', 'Müller')).toBe('AM')
    expect(getPersonInitials('  alex ', '  schneider ')).toBe('AS')
  })

  test('uses only the first initial of a multi-word first name when last name is present', () => {
    expect(getPersonInitials('Oma Gerdi', 'Müller')).toBe('OM')
  })

  test('uses the first two words when there is no last name', () => {
    expect(getPersonInitials('Oma Gerdi')).toBe('OG')
    expect(getPersonInitials('Maria Anna Theresia')).toBe('MA')
    expect(getPersonInitials('Anna   Maria')).toBe('AM')
  })

  test('uses a single initial for a single-word first name', () => {
    expect(getPersonInitials('Christian')).toBe('C')
    expect(getPersonInitials('  lena  ')).toBe('L')
  })

  test('falls back to the last name initial when first name is empty', () => {
    expect(getPersonInitials('', 'Wagner')).toBe('W')
    expect(getPersonInitials(undefined, '  wagner ')).toBe('W')
  })

  test('handles unicode letters and skips leading symbols', () => {
    expect(getPersonInitials('Ömer', 'Çelik')).toBe('ÖÇ')
    expect(getPersonInitials('+ Anna', 'Maria')).toBe('AM')
    expect(getPersonInitials('👩‍🦰 Lena')).toBe('L')
  })

  test('returns ? when names are missing or placeholders', () => {
    expect(getPersonInitials()).toBe('?')
    expect(getPersonInitials('', '')).toBe('?')
    expect(getPersonInitials('   ', undefined)).toBe('?')
    expect(getPersonInitials('?')).toBe('?')
    expect(getPersonInitials('+', '+')).toBe('?')
  })
})

describe('formatLifespan', () => {
  test('formats both birth and death years with an en dash', () => {
    expect(formatLifespan('1948-03-12', '2021-11-02')).toBe('1948 \u2013 2021')
    expect(formatLifespan('1948', '2021')).toBe('1948 \u2013 2021')
  })

  test('formats only a birth year with an asterisk', () => {
    expect(formatLifespan('1985-04-12')).toBe('* 1985')
    expect(formatLifespan('1985')).toBe('* 1985')
    expect(formatLifespan('circa 1985')).toBe('* 1985')
  })

  test('keeps non-year birth text trimmed', () => {
    expect(formatLifespan('  Spring  ')).toBe('Spring')
  })

  test('formats only a death year with a dagger', () => {
    expect(formatLifespan('', '2021-11-02')).toBe('\u2020 2021')
    expect(formatLifespan(undefined, '2021')).toBe('\u2020 2021')
  })

  test('returns an empty string when both dates are missing', () => {
    expect(formatLifespan()).toBe('')
    expect(formatLifespan('', '')).toBe('')
    expect(formatLifespan('   ', '  ')).toBe('')
  })
})
