import { describe, expect, it } from 'vitest'
import {
  generateDuplicatedRoutesWarnings,
  warnDeprecatedDefaultViews,
  warnDuplicatedRoutes,
} from './generateDuplicateRoutesWarnings'
import { RouteTree } from '../core/tree'
import { resolveOptions } from '../options'
import { mockWarn } from '../../tests/vitest-mock-warn'
import { join } from 'pathe'

const DEFAULT_OPTIONS = resolveOptions({})

mockWarn()

const ROOT = '/app'
const FOLDER_EXTENSIONS_OPTIONS = resolveOptions({
  root: ROOT,
  extensions: ['.vue'],
  routesFolder: [{ src: 'pages' }, { src: 'docs', extensions: ['.page.vue'] }],
})

describe('warnDuplicatedRoutes', () => {
  it('tells which file to remove when _parent replaces it', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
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
    const tree = new RouteTree(DEFAULT_OPTIONS)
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
    const tree = new RouteTree(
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
    const tree = new RouteTree(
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

  it('uses the extensions of each folder to detect deprecated suffixes', () => {
    const tree = new RouteTree(FOLDER_EXTENSIONS_OPTIONS)
    // `.page.vue` is not an extension in the pages folder, so this file is not
    // an explicit @default view
    tree.insert(
      '(a)/foo@default.page',
      join(ROOT, 'pages/(a)/foo@default.page.vue')
    )
    tree.insert(
      '(b)/foo@default.page',
      join(ROOT, 'pages/(b)/foo@default.page.vue')
    )

    warnDuplicatedRoutes(tree)

    expect('VUE_ROUTER_B0032').toHaveBeenWarned()
    expect('pages/(a)/foo@default.page.vue').toHaveBeenWarned()
    expect('pages/(b)/foo@default.page.vue').toHaveBeenWarned()
    expect('The "@default" view suffix').not.toHaveBeenWarned()
  })

  it('lists every file that creates the same route', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    tree.insert('foo', 'foo.vue')
    tree.insert('(group)/foo', '(group)/foo.vue')

    warnDuplicatedRoutes(tree)

    expect('VUE_ROUTER_B0032').toHaveBeenWarned()
    expect('"(group)/foo.vue"').toHaveBeenWarned()
    expect('"foo.vue"').toHaveBeenWarned()
  })

  // https://github.com/vuejs/router/issues/3009
  it('does not warn about a parent file with an index child', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    tree.insert('users', 'users.vue')
    tree.insert('users/index', 'users/index.vue')

    warnDuplicatedRoutes(tree)

    expect('VUE_ROUTER_B0032').not.toHaveBeenWarned()
    expect(generateDuplicatedRoutesWarnings(tree)).toBe('')
  })
})

describe('warnDeprecatedDefaultViews', () => {
  it('detects @default files using the extensions of their folder', () => {
    const tree = new RouteTree(FOLDER_EXTENSIONS_OPTIONS)
    tree.insert(
      'guide@default.page',
      join(ROOT, 'pages/guide@default.page.vue')
    )
    tree.insert('api@default', join(ROOT, 'docs/api@default.page.vue'))

    warnDeprecatedDefaultViews(tree)

    expect(
      `"${join(ROOT, 'docs/api@default.page.vue')}" is deprecated`
    ).toHaveBeenWarned()
    expect(join(ROOT, 'pages/guide@default.page.vue')).not.toHaveBeenWarned()
  })
})

describe('generateDuplicatedRoutesWarnings', () => {
  it('generates a runtime warning for each duplicated route', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    tree.insert('nested/_parent', 'nested/_parent.vue')
    tree.insert('nested', 'nested.vue')
    tree.insert('foo', 'foo.vue')
    tree.insert('(group)/foo', '(group)/foo.vue')

    expect(generateDuplicatedRoutesWarnings(tree)).toMatchInlineSnapshot(`
      "console.warn(['[vue-router] Conflicting files found for route "/foo":', '- (group)/foo.vue', '- foo.vue'].join('\\n'))
      console.warn(['[vue-router] Conflicting files found for route "/nested":', '- nested.vue (replaced, never used)'].join('\\n'))"
    `)
  })

  it('uses file paths relative to the root', () => {
    const tree = new RouteTree(FOLDER_EXTENSIONS_OPTIONS)
    tree.insert('foo', join(ROOT, 'pages/foo.vue'))
    tree.insert('(group)/foo', join(ROOT, 'pages/(group)/foo.vue'))

    const code = generateDuplicatedRoutesWarnings(tree)

    expect(code).toContain(`'- pages/(group)/foo.vue', '- pages/foo.vue'`)
    expect(code).not.toContain(ROOT)
  })

  it('generates nothing without conflicts', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    tree.insert('foo', 'foo.vue')

    expect(generateDuplicatedRoutesWarnings(tree)).toBe('')
  })
})
