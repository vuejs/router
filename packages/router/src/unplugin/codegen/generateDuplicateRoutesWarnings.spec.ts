import { describe, expect, it } from 'vitest'
import {
  generateDuplicatedRoutesWarnings,
  warnDuplicatedRoutes,
} from './generateDuplicateRoutesWarnings'
import { PrefixTree, collectDuplicatedRoutes } from '../core/tree'
import { ImportsMap } from '../core/utils'
import { generateRouteRecords } from './generateRouteRecords'
import { createRouterMatcher } from '../../matcher'
import type { RouteRecordRaw } from '../../types'
import { resolveOptions } from '../options'
import { mockWarn } from '../../tests/vitest-mock-warn'

const DEFAULT_OPTIONS = resolveOptions({})

describe('collectDuplicatedRoutes', () => {
  const trees: Record<string, (tree: PrefixTree) => void> = {
    // https://github.com/vuejs/router/issues/2791
    'path override': tree => {
      tree.insert('settings', 'settings.vue')
      tree.insert('settings/general', 'settings/general.vue')
      tree
        .insert('settings.overlay', 'settings.overlay.vue')
        .setCustomRouteBlock('settings.overlay.vue', { path: '/settings' })
      tree.insert('settings.overlay/general', 'settings.overlay/general.vue')
    },
    'route group': tree => {
      tree.insert('foo', 'foo.vue')
      tree.insert('(group)/foo', '(group)/foo.vue')
    },
    'group index route': tree => {
      tree.insert('(group)/foo/index', '(group)/foo/index.vue')
      tree.insert('foo', 'foo.vue')
    },
    'renamed param': tree => {
      tree.insert('users/[userId]', 'users/[userId].vue')
      tree.insert('users/[id]', 'users/[id].vue')
    },
  }

  it.each(Object.keys(trees))(
    'reports the file the router matches with a %s',
    name => {
      const tree = new PrefixTree(DEFAULT_OPTIONS)
      trees[name](tree)
      // evaluate the generated routes as an app does
      const routes: RouteRecordRaw[] = new Function(
        `return ${generateRouteRecords(tree, DEFAULT_OPTIONS, new ImportsMap())}`
      )()
      const matcher = createRouterMatcher(routes, {})

      const duplicates = collectDuplicatedRoutes(tree)
      expect(duplicates.length).toBeGreaterThan(0)
      for (const { fullPath, matched } of duplicates) {
        const route = matcher.resolve(
          { path: fullPath.replace(/:\w+/g, '1') },
          undefined as any
        )
        expect(String(route.matched.at(-1)?.components?.default)).toContain(
          `'${matched[0]}'`
        )
      }
    }
  )
})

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

  it('tells which file is shadowed and by which file', () => {
    const tree = new PrefixTree(DEFAULT_OPTIONS)
    tree.insert('foo', 'foo.vue')
    tree.insert('(group)/foo', '(group)/foo.vue')

    warnDuplicatedRoutes(tree)

    expect(
      'This URL never resolves to "foo.vue": "(group)/foo.vue" matches it first.'
    ).toHaveBeenWarned()
    expect(
      'fix: Remove "foo.vue" or give it a different path.'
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
      "console.warn(['[vue-router] Conflicting files found for route "/foo":', '- (group)/foo.vue (matched)', '- foo.vue (shadowed, never matched by URL)'].join('\\n'))
      console.warn(['[vue-router] Conflicting files found for route "/nested":', '- nested/_parent.vue (matched)', '- nested.vue (replaced, never used)'].join('\\n'))"
    `)
  })

  it('generates nothing without conflicts', () => {
    const tree = new PrefixTree(DEFAULT_OPTIONS)
    tree.insert('foo', 'foo.vue')

    expect(generateDuplicatedRoutesWarnings(tree)).toBe('')
  })
})
