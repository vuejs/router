import { describe, expect, it } from 'vitest'
import { PARAM_PARSER_BOOL } from './booleans'

describe('PARAM_PARSER_BOOL', () => {
  describe('get() - Single Values', () => {
    it('parses true and false', () => {
      expect(PARAM_PARSER_BOOL.get('true')).toBe(true)
      expect(PARAM_PARSER_BOOL.get('false')).toBe(false)
    })

    it('returns null for nullish values (absent optional path param)', () => {
      expect(PARAM_PARSER_BOOL.get(null)).toBe(null)
      expect(PARAM_PARSER_BOOL.get(undefined)).toBe(null)
    })

    it('throws for invalid string values', () => {
      expect(() => PARAM_PARSER_BOOL.get('')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('TRUE')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('False')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('yes')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('no')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('1')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('0')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('on')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('off')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('maybe')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('invalid')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('true1')).toThrow()
      expect(() => PARAM_PARSER_BOOL.get('falsy')).toThrow()
    })
  })

  describe('get() - Array Values', () => {
    it('parses arrays of valid boolean values', () => {
      expect(PARAM_PARSER_BOOL.get(['true', 'false'])).toEqual([true, false])
    })

    it('handles empty arrays', () => {
      expect(PARAM_PARSER_BOOL.get([])).toEqual([])
    })

    it('throws for arrays with invalid values', () => {
      expect(() => PARAM_PARSER_BOOL.get(['true', 'invalid'])).toThrow()
      expect(() => PARAM_PARSER_BOOL.get(['invalid'])).toThrow()
      expect(() => PARAM_PARSER_BOOL.get(['yes', 'no'])).toThrow()
    })
  })

  describe('set() - Single Values', () => {
    it('converts boolean values to strings', () => {
      expect(PARAM_PARSER_BOOL.set(true)).toBe('true')
      expect(PARAM_PARSER_BOOL.set(false)).toBe('false')
    })

    it('preserves null values', () => {
      expect(PARAM_PARSER_BOOL.set(null)).toBe(null)
    })

    it('preserves undefined values', () => {
      expect(PARAM_PARSER_BOOL.set(undefined)).toBe(undefined)
    })
  })

  describe('set() - Array Values', () => {
    it('converts arrays of booleans to arrays of strings', () => {
      expect(PARAM_PARSER_BOOL.set([true])).toEqual(['true'])
      expect(PARAM_PARSER_BOOL.set([false])).toEqual(['false'])
      expect(PARAM_PARSER_BOOL.set([true, false])).toEqual(['true', 'false'])
      expect(PARAM_PARSER_BOOL.set([true, false, true])).toEqual([
        'true',
        'false',
        'true',
      ])
    })

    it('handles empty arrays', () => {
      expect(PARAM_PARSER_BOOL.set([])).toEqual([])
    })
  })
})
