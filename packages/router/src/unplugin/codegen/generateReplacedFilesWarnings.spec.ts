import { describe, expect, it } from 'vitest'
import {
  generateReplacedFilesWarnings,
  warnDeprecatedDefaultViews,
  warnReplacedFiles,
  warnSameUrlPages,
  warnUnknownPathParams,
} from './generateReplacedFilesWarnings'
import { RouteTree } from '../core/tree'
import { EditableTreeNode } from '../core/extendRoutes'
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

describe('warnReplacedFiles', () => {
  it('tells which file to remove when _parent replaces it', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    tree.insert('nested/_parent', 'nested/_parent.vue')
    tree.insert('nested', 'nested.vue')

    warnReplacedFiles(tree)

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

    warnReplacedFiles(tree)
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

    warnReplacedFiles(tree)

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

    warnReplacedFiles(tree)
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
    // `.page.vue` is not an extension in the pages folder, so these files are
    // in the "default.page" view, not explicit @default views
    tree.insert(
      'foo/_parent@default.page',
      join(ROOT, 'pages/foo/_parent@default.page.vue')
    )
    tree.insert('foo@default.page', join(ROOT, 'pages/foo@default.page.vue'))

    warnReplacedFiles(tree)

    expect('VUE_ROUTER_B0032').toHaveBeenWarned()
    expect('The "@default" view suffix').not.toHaveBeenWarned()
  })

  // https://github.com/vuejs/router/issues/3009
  it('does not warn about a parent file with an index child', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    tree.insert('users', 'users.vue')
    tree.insert('users/index', 'users/index.vue')

    warnReplacedFiles(tree)

    expect('VUE_ROUTER_B0032').not.toHaveBeenWarned()
    expect(generateReplacedFilesWarnings(tree)).toBe('')
  })
})

describe('warnSameUrlPages', () => {
  it.each([
    [['foo.vue', '(group)/foo.vue']],
    [['(a)/index.vue', '(b)/index.vue']],
    [['(group)/foo/index.vue', 'foo.vue']],
  ])('warns about pages at the same URL in %j', files => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    for (const file of files) tree.insert(file.slice(0, -4), file)

    warnSameUrlPages(tree)

    expect(
      `Files ${files.map(file => `"${file}"`).join(', ')} create pages at the same URL`
    ).toHaveBeenWarned()
  })

  it('does not warn about layouts or named views', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    // https://github.com/vuejs/router/issues/3018
    tree.insert('(app)', '(app).vue')
    tree.insert('(app)/home', '(app)/home.vue')
    tree.insert('(landing)/index', '(landing)/index.vue')
    tree.insert('users', 'users.vue')
    tree.insert('users/index', 'users/index.vue')
    tree.insert('users/index@aside', 'users/index@aside.vue')

    warnSameUrlPages(tree)

    expect('VUE_ROUTER_B0036').not.toHaveBeenWarned()
  })

  it('does not warn about params with different regexps', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    tree
      .insert('(a)/users/[id]', '(a)/users/[id].vue')
      .setCustomRouteBlock('(a)/users/[id].vue', {
        params: { path: { id: { re: '\\d+' } } },
      })
    tree
      .insert('(b)/users/[id]', '(b)/users/[id].vue')
      .setCustomRouteBlock('(b)/users/[id].vue', {
        params: { path: { id: { re: '[a-z]+' } } },
      })

    warnSameUrlPages(tree)

    expect('VUE_ROUTER_B0036').not.toHaveBeenWarned()
  })

  // https://github.com/vuejs/router/issues/2791
  it('does not warn about a path override', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    tree.insert('settings', 'settings.vue')
    tree
      .insert('settings-modal', 'settings-modal.vue')
      .setCustomRouteBlock('settings-modal.vue', { path: '/settings' })
    // the override of a layout applies to its children
    tree.insert('settings/general', 'settings/general.vue')
    tree
      .insert('settings-overlay/_parent', 'settings-overlay/_parent.vue')
      .setCustomRouteBlock('settings-overlay/_parent.vue', {
        path: '/settings',
      })
    tree.insert('settings-overlay/general', 'settings-overlay/general.vue')

    warnSameUrlPages(tree)

    expect('VUE_ROUTER_B0036').not.toHaveBeenWarned()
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

describe('warnUnknownPathParams', () => {
  it('warns for a param that is not in the path of the route', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    const node = tree.insert('users/[id]', 'users/[id].vue')
    node.setCustomRouteBlock('users/[id].vue', {
      params: { path: { id: 'int', typo: 'int' } },
    })

    warnUnknownPathParams(tree)

    expect(
      'declares "typo", but it is not a param of "[id]"'
    ).toHaveBeenWarnedTimes(1)
  })

  it('uses the path set after reading the params in extendRoute()', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    const node = tree.insert('users', 'users.vue')
    node.setCustomRouteBlock('users.vue', {
      params: { path: { id: 'int' } },
    })

    const route = new EditableTreeNode(node)
    expect(route.params).toEqual([])
    route.path = '/users/:id'

    warnUnknownPathParams(tree)

    expect('VUE_ROUTER_B0041').not.toHaveBeenWarned()
  })
})

describe('generateReplacedFilesWarnings', () => {
  it('generates a runtime warning for each replaced file', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    tree.insert('nested/_parent', 'nested/_parent.vue')
    tree.insert('nested', 'nested.vue')

    expect(generateReplacedFilesWarnings(tree)).toMatchInlineSnapshot(`
      "console.warn(['[vue-router] Conflicting files found for route "/nested":', '- nested.vue (replaced, never used)'].join('\\n'))"
    `)
  })

  it('generates nothing without conflicts', () => {
    const tree = new RouteTree(DEFAULT_OPTIONS)
    tree.insert('foo', 'foo.vue')

    expect(generateReplacedFilesWarnings(tree)).toBe('')
  })
})
