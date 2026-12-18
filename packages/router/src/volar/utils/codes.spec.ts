import { describe, expect, it } from 'vitest'
import type { Code } from '@vue/language-core'
import { replaceSourceRange, toString } from './codes'

describe('Volar code rewrites', () => {
  it('preserves source offsets and features across repeated insertions', () => {
    const features = { navigation: true }
    const codes: Code[] = ['prefix ', ['useRoute()', 'setup', 10, features]]

    replaceSourceRange(codes, 'setup', 18, 18, '<Route>')
    replaceSourceRange(codes, 'setup', 10, 10, '(')
    replaceSourceRange(codes, 'setup', 20, 20, ')')

    expect(toString(codes)).toBe('prefix (useRoute<Route>())')
    expect(codes.filter(code => typeof code !== 'string')).toEqual([
      ['useRoute', 'setup', 10, features],
      ['()', 'setup', 18, features],
    ])
  })

  it('leaves other sources untouched', () => {
    const codes: Code[] = [['useRoute()', 'other', 0, {}]]
    replaceSourceRange(codes, 'setup', 8, 8, '<Route>')
    expect(toString(codes)).toBe('useRoute()')
  })

  it('handles full replacement, deletion, and invalid ranges', () => {
    const features = { navigation: true }
    const codes: Code[] = [['abcdef', 'setup', 10, features]]

    expect(replaceSourceRange(codes, 'setup', 14, 12, 'x')).toBe(false)
    expect(replaceSourceRange(codes, 'setup', 12, 14, '')).toBe(true)
    expect(toString(codes)).toBe('abef')
    expect(codes).toEqual([
      ['ab', 'setup', 10, features],
      ['ef', 'setup', 14, features],
    ])

    const full: Code[] = [['abc', 'setup', 0, features]]
    expect(replaceSourceRange(full, 'setup', 0, 3, 'XYZ')).toBe(true)
    expect(full).toEqual(['XYZ'])
  })
})
