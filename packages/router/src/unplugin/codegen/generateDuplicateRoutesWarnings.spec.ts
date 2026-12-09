import { describe, expect, it } from 'vitest'
import {
  generateDuplicatedRoutesWarnings,
  warnDuplicatedRoutes,
} from './generateDuplicateRoutesWarnings'
import { PrefixTree } from '../core/tree'
import { resolveOptions } from '../options'
import { mockWarn } from '../../tests/vitest-mock-warn'

const DEFAULT_OPTIONS = resolveOptions({})

describe('warnDuplicatedRoutes', () => {
  mockWarn()

  it('tells which file to remove when _parent replaces it', () => {
    const tree = new PrefixTree(DEFAULT_OPTIONS)
    tree.insert('nested/_parent', 'nested/_parent.vue')
    tree.insert('nested', 'nested.vue')

    warnDuplicatedRoutes(tree)

    expect(
      'Another file replaces "nested.vue" in the same route, so it is never used.'
    ).toHaveBeenWarned()
    expect('fix: Remove "nested.vue".').toHaveBeenWarned()
  })

  it('lists every file that creates the same route', () => {
    const tree = new PrefixTree(DEFAULT_OPTIONS)
    tree.insert('foo', 'foo.vue')
    tree.insert('(group)/foo', '(group)/foo.vue')

    warnDuplicatedRoutes(tree)

    expect(
      'Conflicting files found for route "/foo": "(group)/foo.vue", "foo.vue". They all create this route, so some of them may never be matched.'
    ).toHaveBeenWarned()
    expect(
      'fix: Remove one of "(group)/foo.vue", "foo.vue" or give it a different path.'
    ).toHaveBeenWarned()
  })
})

describe('generateDuplicatedRoutesWarnings', () => {
  it('generates a runtime warning for each duplicated route', () => {
    const tree = new PrefixTree(DEFAULT_OPTIONS)
    tree.insert('nested/_parent', 'nested/_parent.vue')
    tree.insert('nested', 'nested.vue')
    tree.insert('foo', 'foo.vue')
    tree.insert('(group)/foo', '(group)/foo.vue')

    expect(generateDuplicatedRoutesWarnings(tree)).toMatchInlineSnapshot(`
      "console.warn(['[vue-router] Conflicting files found for route "/foo":', '- (group)/foo.vue', '- foo.vue'].join('\\n'))
      console.warn(['[vue-router] Conflicting files found for route "/nested":', '- nested.vue (replaced, never used)'].join('\\n'))"
    `)
  })

  it('generates nothing without conflicts', () => {
    const tree = new PrefixTree(DEFAULT_OPTIONS)
    tree.insert('foo', 'foo.vue')

    expect(generateDuplicatedRoutesWarnings(tree)).toBe('')
  })
})
