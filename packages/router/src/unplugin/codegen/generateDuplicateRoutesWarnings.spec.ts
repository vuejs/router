import { describe, expect, it } from 'vitest'
import {
  generateDuplicatedRoutesWarnings,
  warnDeprecatedDefaultViews,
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
    expect(
      'fix: Remove "nested.vue". Defining both a "_parent" file and a sibling file for the same route is deprecated; keep only the "_parent" file. Removing a file leaves the route tree inconsistent until the dev server restarts.'
    ).toHaveBeenWarned()
    expect(
      'see: https://router.vuejs.org/errors/vue_router_b0032'
    ).toHaveBeenWarned()
  })

  it('deprecates the explicit @default view suffix', () => {
    const tree = new PrefixTree(DEFAULT_OPTIONS)
    tree.insert('foo', 'foo.vue')
    tree.insert('foo@default', 'foo@default.vue')

    warnDuplicatedRoutes(tree)
    warnDeprecatedDefaultViews(tree)

    expect(
      'The "@default" view suffix in "foo@default.vue" is deprecated; use the plain file name instead.'
    ).toHaveBeenWarned()
    expect(
      'The explicit "@default" view suffix in "foo@default.vue" is deprecated because the default view is already implied by the file name.'
    ).toHaveBeenWarned()
    expect(
      'see: https://router.vuejs.org/errors/vue_router_b0033'
    ).toHaveBeenWarned()
  })

  it('detects the "_parent" suffix with a multi-part extension', () => {
    const tree = new PrefixTree(
      resolveOptions({ extensions: ['.vue', '.page.vue'] })
    )
    tree.insert('nested/_parent', 'nested/_parent.page.vue')
    tree.insert('nested', 'nested.page.vue')

    warnDuplicatedRoutes(tree)

    expect(
      'fix: Remove "nested.page.vue". Defining both a "_parent" file and a sibling file for the same route is deprecated; keep only the "_parent" file. Removing a file leaves the route tree inconsistent until the dev server restarts.'
    ).toHaveBeenWarned()
  })

  it('detects the "@default" suffix with a multi-part extension', () => {
    const tree = new PrefixTree(
      resolveOptions({ extensions: ['.vue', '.page.vue'] })
    )
    tree.insert('foo', 'foo.page.vue')
    tree.insert('foo@default', 'foo@default.page.vue')

    warnDuplicatedRoutes(tree)
    warnDeprecatedDefaultViews(tree)

    expect(
      'The "@default" view suffix in "foo@default.page.vue" is deprecated; use the plain file name instead.'
    ).toHaveBeenWarned()
    expect(
      'The explicit "@default" view suffix in "foo@default.page.vue" is deprecated because the default view is already implied by the file name.'
    ).toHaveBeenWarned()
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
