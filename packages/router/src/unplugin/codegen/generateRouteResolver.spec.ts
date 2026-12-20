import { beforeEach, describe, expect, it } from 'vitest'
import { createRootTreeNode, type TreeNode } from '../core/tree'
import { resolveOptions } from '../options'
import {
  generateRouteResolver,
  generateRouteRecord,
  generateRouteRecordHash,
  generateRouteRecordQuery,
} from './generateRouteResolver'
import { ImportsMap } from '../core/utils'
import type { ParamParserRegistry } from './generateParamParsers'
import { mockWarn } from '../../tests/vitest-mock-warn'
import type { CustomRouteBlockHashParamOptions } from '../core/customBlock'

const DEFAULT_OPTIONS = resolveOptions({ caseSensitive: true })
let DEFAULT_STATE: Parameters<typeof generateRouteRecord>[0]['state'] = {
  id: 0,
  matchableRecords: [],
}

beforeEach(() => {
  DEFAULT_STATE = {
    id: 0,
    matchableRecords: [],
  }
})

describe('generateRouteRecordQuery', () => {
  let importsMap!: ImportsMap
  beforeEach(() => {
    importsMap = new ImportsMap()
  })

  it('returns empty string for non-matchable nodes without query params', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const node = tree.insert('a/b', 'a/b.vue').parent! // non-matchable parent
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toBe('')
  })

  it('returns empty string when no query params in a matchable node', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toBe('')
  })

  it('generates query params for non-matchable nodes when they have query params', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const node = tree.insert('a/b', 'a/b.vue').parent! // non-matchable parent
    // Add query params to the non-matchable parent
    node.value.setEditOverride('params', {
      query: { search: {} },
    })
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('search', 'search', 'value')
        ],"
    `)
  })

  it('does not includes query params from parent nodes', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const parentNode = tree.insert('parent', 'parent.vue')
    const childNode = tree.insert('parent/child', 'parent/child.vue')

    // Add query params to parent
    parentNode.value.setEditOverride('params', {
      query: {
        parentParam: {},
      },
    })

    // Add query params to child
    childNode.value.setEditOverride('params', {
      query: {
        childParam: { parser: 'int' },
      },
    })

    expect(
      generateRouteRecordQuery({
        importsMap,
        node: childNode,
        paramParsersMap: new Map(),
      })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('childParam', 'childParam', 'value', PARAM_PARSER_INT)
        ],"
    `)
  })

  it('generates query property with single query param', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    // Mock the queryParams getter
    node.value.setEditOverride('params', {
      query: { search: {} },
    })
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('search', 'search', 'value')
        ],"
    `)
  })

  it("emits identical query code for parser: 'string' and no parser", () => {
    const treeNone = createRootTreeNode(DEFAULT_OPTIONS)
    const nodeNone = treeNone.insert('a', 'a.vue')
    nodeNone.value.setEditOverride('params', {
      query: { search: {} },
    })

    const treeString = createRootTreeNode(DEFAULT_OPTIONS)
    const nodeString = treeString.insert('a', 'a.vue')
    nodeString.value.setEditOverride('params', {
      query: { search: { parser: 'string' } },
    })

    const noneImports = new ImportsMap()
    const stringImports = new ImportsMap()

    const noneCode = generateRouteRecordQuery({
      importsMap: noneImports,
      node: nodeNone,
      paramParsersMap: new Map(),
    })
    const stringCode = generateRouteRecordQuery({
      importsMap: stringImports,
      node: nodeString,
      paramParsersMap: new Map(),
    })

    expect(stringCode).toBe(noneCode)
    expect(stringImports.toString()).toBe(noneImports.toString())
  })

  it('generates query property with multiple query params', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    node.value.setEditOverride('params', {
      query: {
        search: {},
        page: { parser: 'int' },
        active: { parser: 'bool' },
      },
    })
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('search', 'search', 'value'),
          new MatcherPatternQueryParam('page', 'page', 'value', PARAM_PARSER_INT),
          new MatcherPatternQueryParam('active', 'active', 'value', PARAM_PARSER_BOOL)
        ],"
    `)
  })

  it('adds MatcherPatternQueryParam import', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    node.value.setEditOverride('params', {
      query: { search: {} },
    })

    generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })

    expect(
      importsMap.has('vue-router/experimental', 'MatcherPatternQueryParam')
    ).toBe(true)
  })

  it('generates query param with format "value"', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    node.value.setEditOverride('params', {
      query: { search: { format: 'value' } },
    })
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('search', 'search', 'value')
        ],"
    `)
  })

  it('generates query param with format "array"', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    node.value.setEditOverride('params', {
      query: { tags: { format: 'array' } },
    })
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('tags', 'tags', 'array')
        ],"
    `)
  })

  it('generates query param with default value', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    node.value.setEditOverride('params', {
      query: { limit: { default: '10' } },
    })
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('limit', 'limit', 'value', {}, 10)
        ],"
    `)
  })

  it('generates query param with format and default value', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    node.value.setEditOverride('params', {
      query: { page: { parser: 'int', format: 'array', default: '1' } },
    })
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('page', 'page', 'array', PARAM_PARSER_INT, 1)
        ],"
    `)
  })

  it('generates query param with required and default', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    node.value.setEditOverride('params', {
      query: { page: { parser: 'int', default: '1', required: true } },
    })
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('page', 'page', 'value', PARAM_PARSER_INT, 1, true)
        ],"
    `)
  })

  it('generates mixed query params with different configurations', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    node.value.setEditOverride('params', {
      query: {
        q: { format: 'value' },
        tags: { format: 'array' },
        limit: { parser: 'int', default: '20' },
        active: { default: 'true' },
      },
    })
    expect(
      generateRouteRecordQuery({ importsMap, node, paramParsersMap: new Map() })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('q', 'q', 'value'),
          new MatcherPatternQueryParam('tags', 'tags', 'array'),
          new MatcherPatternQueryParam('limit', 'limit', 'value', PARAM_PARSER_INT, 20),
          new MatcherPatternQueryParam('active', 'active', 'value', {}, true)
        ],"
    `)
  })

  describe('raw param parsers', () => {
    function rawParsersMap(name: string): ParamParserRegistry {
      return new Map([
        [
          name,
          {
            filePath: `/abs/parsers/${name}`,
            isRaw: true,
          },
        ],
      ])
    }

    it('forces format=array for raw query parsers without user format', () => {
      const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
      node.value.setEditOverride('params', {
        query: { tags: { parser: 'set' } },
      })
      const result = generateRouteRecordQuery({
        importsMap,
        node,
        paramParsersMap: rawParsersMap('set'),
      })
      expect(result).toContain(
        `new MatcherPatternQueryParam('tags', 'tags', 'array', _normalized_PARAM_PARSER__set)`
      )
    })

    it('forces format=array and emits a runtime warn when user specifies format=value', () => {
      const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
      node.value.setEditOverride('params', {
        query: { tags: { parser: 'set', format: 'value' } },
      })
      const result = generateRouteRecordQuery({
        importsMap,
        node,
        paramParsersMap: rawParsersMap('set'),
      })
      expect(result).toContain(
        `new MatcherPatternQueryParam('tags', 'tags', 'array', _normalized_PARAM_PARSER__set)`
      )
      expect(result).toContain('console.warn(')
      expect(result).toContain(
        `Query param "tags" in route "/a" uses raw param parser "set"`
      )
    })

    it('keeps user format=array for raw parsers without emitting a runtime warn', () => {
      const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
      node.value.setEditOverride('params', {
        query: { tags: { parser: 'set', format: 'array' } },
      })
      const result = generateRouteRecordQuery({
        importsMap,
        node,
        paramParsersMap: rawParsersMap('set'),
      })
      expect(result).toContain(
        `new MatcherPatternQueryParam('tags', 'tags', 'array', _normalized_PARAM_PARSER__set)`
      )
      expect(result).not.toContain('console.warn(')
    })

    it('does not force array for non-raw parsers', () => {
      const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
      node.value.setEditOverride('params', {
        query: { page: { parser: 'date', format: 'value' } },
      })
      const paramParsersMap: ParamParserRegistry = new Map([
        [
          'date',
          {
            filePath: '/abs/parsers/date',
            isRaw: false,
          },
        ],
      ])
      const result = generateRouteRecordQuery({
        importsMap,
        node,
        paramParsersMap,
      })
      expect(result).toContain(
        `new MatcherPatternQueryParam('page', 'page', 'value', _normalized_PARAM_PARSER__date)`
      )
    })
  })
})

describe('query parsers', () => {
  const paramParsersMap: ParamParserRegistry = new Map([
    ['search', { filePath: '/app/params/search.ts', isQuery: true }],
  ])

  it('emits query parsers in declaration order among query params', () => {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('a', 'a.vue')
    node.value.setEditOverride('params', {
      query: { page: 'int', $parsers: ['search'], tab: {} },
    })
    expect(
      generateRouteRecordQuery({
        importsMap: new ImportsMap(),
        node,
        paramParsersMap,
      })
    ).toMatchInlineSnapshot(`
      "query: [
          new MatcherPatternQueryParam('page', 'page', 'value', PARAM_PARSER_INT),
          QUERY_PARSER__search,
          new MatcherPatternQueryParam('tab', 'tab', 'value')
        ],"
    `)
  })

  it('imports used query parsers without normalizing them', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree
      .insert('a', 'a.vue')
      .value.setEditOverride('params', { query: { $parsers: ['search'] } })
    const importsMap = new ImportsMap()
    const code = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      paramParsersMap
    )
    expect(importsMap.toString()).toContain(
      "import { parser as QUERY_PARSER__search } from '/app/params/search.ts'"
    )
    expect(code).not.toContain('_normalizeParamParser')
  })

  it('does not import parsers used as the wrong kind', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('a', 'a.vue').value.setEditOverride('params', {
      query: { q: 'search', $parsers: ['date'] },
    })
    const importsMap = new ImportsMap()
    const code = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map([
        ...paramParsersMap,
        ['date', { filePath: '/app/params/date.ts' }],
      ])
    )
    expect(importsMap.toString()).not.toContain('/app/params/')
    expect(code).not.toContain('PARSER__')
  })
})

describe('generateRouteRecord', () => {
  it('serializes a simple static path', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const importsMap = new ImportsMap()
    const paramParsersMap: ParamParserRegistry = new Map()
    expect(
      generateRouteRecord({
        node: tree.insert('a', 'a.vue'),
        parentVar: null,
        state: DEFAULT_STATE,
        options: DEFAULT_OPTIONS,
        importsMap,
        paramParsersMap,
      })
    ).toMatchInlineSnapshot(`
      "const __route_0 = normalizeRouteRecord({
        name: '/a',
        path: new MatcherPatternPathStatic('/a'),
        components: {
          'default': () => import('a.vue')
        },
      })"
    `)
    expect(
      generateRouteRecord({
        node: tree.insert('a/b/c', 'a/b/c.vue'),
        parentVar: null,
        state: DEFAULT_STATE,
        options: DEFAULT_OPTIONS,
        importsMap,
        paramParsersMap,
      })
    ).toMatchInlineSnapshot(`
      "const __route_1 = normalizeRouteRecord({
        name: '/a/b/c',
        path: new MatcherPatternPathStatic('/a/b/c'),
        components: {
          'default': () => import('a/b/c.vue')
        },
      })"
    `)
  })

  it('emits identical path code for [id=string] and [id]', () => {
    const treeNone = createRootTreeNode(DEFAULT_OPTIONS)
    const treeString = createRootTreeNode(DEFAULT_OPTIONS)

    const noneImports = new ImportsMap()
    const stringImports = new ImportsMap()

    const noneCode = generateRouteRecord({
      node: treeNone.insert('p/[id]', 'p/[id].vue'),
      parentVar: null,
      state: { id: 0, matchableRecords: [] },
      options: DEFAULT_OPTIONS,
      importsMap: noneImports,
      paramParsersMap: new Map(),
    })
    const stringCode = generateRouteRecord({
      node: treeString.insert('p/[id=string]', 'p/[id=string].vue'),
      parentVar: null,
      state: { id: 0, matchableRecords: [] },
      options: DEFAULT_OPTIONS,
      importsMap: stringImports,
      paramParsersMap: new Map(),
    })

    // file paths differ between fixtures; align them before comparison
    expect(stringCode.replace(/\[id=string\]/g, '[id]')).toBe(noneCode)
    expect(stringImports.toString()).toBe(noneImports.toString())
  })
})

describe('generateRouteResolver', () => {
  it('generates a resolver for a simple tree', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const importsMap = new ImportsMap()
    tree.insert('a', 'a.vue')
    tree.insert('b/c', 'b/c.vue')
    tree.insert('b/c/d', 'b/c/d.vue')
    tree.insert('b/e/f', 'b/c/f.vue')
    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map()
    )

    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/a',
        path: new MatcherPatternPathStatic('/a'),
        components: {
          'default': () => import('a.vue')
        },
      })

      const __route_1 = normalizeRouteRecord({
        name: '/b/c',
        path: new MatcherPatternPathStatic('/b/c'),
        components: {
          'default': () => import('b/c.vue')
        },
      })
      const __route_2 = normalizeRouteRecord({
        name: '/b/c/d',
        path: new MatcherPatternPathStatic('/b/c/d'),
        components: {
          'default': () => import('b/c/d.vue')
        },
        parent: __route_1,
      })
      const __route_3 = normalizeRouteRecord({
        name: '/b/e/f',
        path: new MatcherPatternPathStatic('/b/e/f'),
        components: {
          'default': () => import('b/c/f.vue')
        },
      })

      export const resolver = createFixedResolver([
        __route_2,  // /b/c/d
        __route_3,  // /b/e/f
        __route_1,  // /b/c
        __route_0,  // /a
      ])
      "
    `)
  })

  it('generates case insensitive matchers without caseSensitive', () => {
    const options = resolveOptions({ caseSensitive: false })
    const tree = createRootTreeNode(options)
    tree.insert('a', 'a.vue')
    tree.insert('[id]', '[id].vue')
    const resolver = generateRouteResolver(
      tree,
      options,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toContain(`new MatcherPatternPathStatic('/a', true)`)
    expect(resolver).toContain(`/^\\/([^/]+?)$/i,`)
  })

  it('generates a dynamic resolver with the path options', () => {
    const options = resolveOptions({
      caseSensitive: true,
      trailingSlash: 'always',
      resolver: 'dynamic',
    })
    const tree = createRootTreeNode(options)
    const importsMap = new ImportsMap()
    tree.insert('a', 'a.vue')
    const resolver = generateRouteResolver(tree, options, importsMap, new Map())

    expect(resolver).toContain(`export const resolver = createDynamicResolver([
  __route_0,  // /a
], { caseSensitive: true, trailingSlash: 'always' })`)
    expect(importsMap.toString()).toContain('createDynamicResolver')
    expect(importsMap.toString()).not.toContain('createFixedResolver')
  })

  it('omits default path options in the dynamic resolver', () => {
    const options = resolveOptions({
      caseSensitive: false,
      resolver: 'dynamic',
    })
    const tree = createRootTreeNode(options)
    tree.insert('a', 'a.vue')

    expect(
      generateRouteResolver(tree, options, new ImportsMap(), new Map())
    ).toContain(`\n])\n`)
  })

  it('reuses parent path matcher when possible', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const importsMap = new ImportsMap()
    tree.insert('a', 'a.vue')
    tree.insert('a/index', 'a/index.vue')
    tree.insert('a/about', 'a/about.vue')

    // with a param
    tree.insert('p/[id]', 'p/[id].vue')
    tree.insert('p/[id]/index', 'p/[id]/index.vue')
    tree.insert('p/[id]/details', 'p/[id]/details.vue')

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map()
    )

    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/a',
        path: new MatcherPatternPathStatic('/a'),
        components: {
          'default': () => import('a.vue')
        },
      })
      const __route_1 = normalizeRouteRecord({
        name: '/a/',
        path: __route_0.path,
        components: {
          'default': () => import('a/index.vue')
        },
        parent: __route_0,
      })
      const __route_2 = normalizeRouteRecord({
        name: '/a/about',
        path: new MatcherPatternPathStatic('/a/about'),
        components: {
          'default': () => import('a/about.vue')
        },
        parent: __route_0,
      })

      const __route_3 = normalizeRouteRecord({
        name: '/p/[id]',
        path: new MatcherPatternPathDynamic(
          /^\\/p\\/([^/]+?)$/,
          {
            id: [/* no parser */],
          },
          ["p",1],
          /* trailingSlash */
        ),
        components: {
          'default': () => import('p/[id].vue')
        },
      })
      const __route_4 = normalizeRouteRecord({
        name: '/p/[id]/',
        path: __route_3.path,
        components: {
          'default': () => import('p/[id]/index.vue')
        },
        parent: __route_3,
      })
      const __route_5 = normalizeRouteRecord({
        name: '/p/[id]/details',
        path: new MatcherPatternPathDynamic(
          /^\\/p\\/([^/]+?)\\/details$/,
          {
            id: [/* no parser */],
          },
          ["p",1,"details"],
          /* trailingSlash */
        ),
        components: {
          'default': () => import('p/[id]/details.vue')
        },
        parent: __route_3,
      })

      export const resolver = createFixedResolver([
        __route_2,  // /a/about
        __route_1,  // /a
        __route_0,  // /a
        __route_5,  // /p/:id/details
        __route_4,  // /p/:id
        __route_3,  // /p/:id
      ])
      "
    `)
  })

  it('generates correct nested layouts', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const importsMap = new ImportsMap()
    tree.insert('a', 'a.vue')
    tree.insert('a/(a-home)', 'a/(a-home).vue')
    tree.insert('a/b', 'a/b.vue')
    tree.insert('a/b/c', 'a/b/c.vue')
    tree.insert('a/b/(b-home)', 'a/b/(b-home).vue')
    tree.insert('a/d', 'a/d.vue')
    tree.insert('a/b/e', 'a/b/e.vue')

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map()
    )

    // FIXME: there are conflicting paths here. The order is correct as nested routes appear higher but
    // it should appeand a trailing slash to the children route or the parent
    // Adding it to the parent makes the routing stable but also inconsistent trailing slash
    // I think it's better to not have a stable routing to preserve stable trailing slash

    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/a',
        path: new MatcherPatternPathStatic('/a'),
        components: {
          'default': () => import('a.vue')
        },
      })
      const __route_1 = normalizeRouteRecord({
        name: '/a/(a-home)',
        path: __route_0.path,
        components: {
          'default': () => import('a/(a-home).vue')
        },
        parent: __route_0,
      })
      const __route_2 = normalizeRouteRecord({
        name: '/a/b',
        path: new MatcherPatternPathStatic('/a/b'),
        components: {
          'default': () => import('a/b.vue')
        },
        parent: __route_0,
      })
      const __route_3 = normalizeRouteRecord({
        name: '/a/b/(b-home)',
        path: __route_2.path,
        components: {
          'default': () => import('a/b/(b-home).vue')
        },
        parent: __route_2,
      })
      const __route_4 = normalizeRouteRecord({
        name: '/a/b/c',
        path: new MatcherPatternPathStatic('/a/b/c'),
        components: {
          'default': () => import('a/b/c.vue')
        },
        parent: __route_2,
      })
      const __route_5 = normalizeRouteRecord({
        name: '/a/b/e',
        path: new MatcherPatternPathStatic('/a/b/e'),
        components: {
          'default': () => import('a/b/e.vue')
        },
        parent: __route_2,
      })
      const __route_6 = normalizeRouteRecord({
        name: '/a/d',
        path: new MatcherPatternPathStatic('/a/d'),
        components: {
          'default': () => import('a/d.vue')
        },
        parent: __route_0,
      })

      export const resolver = createFixedResolver([
        __route_4,  // /a/b/c
        __route_5,  // /a/b/e
        __route_3,  // /a/b
        __route_2,  // /a/b
        __route_6,  // /a/d
        __route_1,  // /a
        __route_0,  // /a
      ])
      "
    `)
  })

  it('handles nested routes under layouts with skipped intermediate nodes', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const importsMap = new ImportsMap()

    // Create the file structure from issue #775
    tree.insert('(layout)/_parent', '(layout)/_parent.vue')
    tree.insert('(layout)/(home)', '(layout)/(home).vue')
    tree.insert('(layout)/about/(about)', '(layout)/about/(about).vue')

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map()
    )

    // The about route should have path='/about', not path='/'
    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        /* (removed) name: false */
        path: new MatcherPatternPathStatic('/'),
        components: {
          'default': () => import('(layout)/_parent.vue')
        },
      })
      const __route_1 = normalizeRouteRecord({
        name: '/(layout)/(home)',
        path: __route_0.path,
        components: {
          'default': () => import('(layout)/(home).vue')
        },
        parent: __route_0,
      })
      const __route_2 = normalizeRouteRecord({
        name: '/(layout)/about/(about)',
        path: new MatcherPatternPathStatic('/about'),
        components: {
          'default': () => import('(layout)/about/(about).vue')
        },
        parent: __route_0,
      })

      export const resolver = createFixedResolver([
        __route_2,  // /about
        __route_1,  // /
      ])
      "
    `)
  })

  it('handles nested group routes with same name at different levels', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const importsMap = new ImportsMap()

    // Test case: settings page with nested group layout
    tree.insert('(layout)/_parent', '(layout)/_parent.vue')
    tree.insert('(layout)/(home)', '(layout)/(home).vue')
    tree.insert(
      '(layout)/(settings)/settings',
      '(layout)/(settings)/settings.vue'
    )
    tree.insert(
      '(layout)/(settings)/settings/(general-settings)',
      '(layout)/(settings)/settings/(general-settings).vue'
    )

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map()
    )

    // Both routes should be at /settings path
    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        /* (removed) name: false */
        path: new MatcherPatternPathStatic('/'),
        components: {
          'default': () => import('(layout)/_parent.vue')
        },
      })
      const __route_1 = normalizeRouteRecord({
        name: '/(layout)/(home)',
        path: __route_0.path,
        components: {
          'default': () => import('(layout)/(home).vue')
        },
        parent: __route_0,
      })
      const __route_2 = normalizeRouteRecord({
        name: '/(layout)/(settings)/settings',
        path: new MatcherPatternPathStatic('/settings'),
        components: {
          'default': () => import('(layout)/(settings)/settings.vue')
        },
        parent: __route_0,
      })
      const __route_3 = normalizeRouteRecord({
        name: '/(layout)/(settings)/settings/(general-settings)',
        path: __route_2.path,
        components: {
          'default': () => import('(layout)/(settings)/settings/(general-settings).vue')
        },
        parent: __route_2,
      })

      export const resolver = createFixedResolver([
        __route_3,  // /settings
        __route_2,  // /settings
        __route_1,  // /
      ])
      "
    `)
  })

  it('handles nested group route without intermediate layout file', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const importsMap = new ImportsMap()

    // Test case: only nested (general-settings) without settings.vue
    // The intermediate settings directory should be skipped
    tree.insert('(layout)/_parent', '(layout)/_parent.vue')
    tree.insert('(layout)/(home)', '(layout)/(home).vue')
    tree.insert(
      '(layout)/(settings)/settings/(general-settings)',
      '(layout)/(settings)/settings/(general-settings).vue'
    )

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map()
    )

    // The route should have path '/settings', not '/'
    expect(resolver).toContain(
      "path: new MatcherPatternPathStatic('/settings')"
    )
    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        /* (removed) name: false */
        path: new MatcherPatternPathStatic('/'),
        components: {
          'default': () => import('(layout)/_parent.vue')
        },
      })
      const __route_1 = normalizeRouteRecord({
        name: '/(layout)/(home)',
        path: __route_0.path,
        components: {
          'default': () => import('(layout)/(home).vue')
        },
        parent: __route_0,
      })
      const __route_2 = normalizeRouteRecord({
        name: '/(layout)/(settings)/settings/(general-settings)',
        path: new MatcherPatternPathStatic('/settings'),
        components: {
          'default': () => import('(layout)/(settings)/settings/(general-settings).vue')
        },
        parent: __route_0,
      })

      export const resolver = createFixedResolver([
        __route_2,  // /settings
        __route_1,  // /
      ])
      "
    `)
  })

  it('handles route groups nested under a named route', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const importsMap = new ImportsMap()

    // Test case: route group nested under a named route
    // Structure:
    // nested-routes.vue
    // nested-routes/(route-groups)/a.vue
    // nested-routes/(route-groups)/b.vue
    tree.insert('nested-routes', 'nested-routes.vue')
    tree.insert(
      'nested-routes/(route-groups)/a',
      'nested-routes/(route-groups)/a.vue'
    )
    tree.insert(
      'nested-routes/(route-groups)/b',
      'nested-routes/(route-groups)/b.vue'
    )

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map()
    )

    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/nested-routes',
        path: new MatcherPatternPathStatic('/nested-routes'),
        components: {
          'default': () => import('nested-routes.vue')
        },
      })
      const __route_1 = normalizeRouteRecord({
        name: '/nested-routes/(route-groups)/a',
        path: new MatcherPatternPathStatic('/nested-routes/a'),
        components: {
          'default': () => import('nested-routes/(route-groups)/a.vue')
        },
        parent: __route_0,
      })
      const __route_2 = normalizeRouteRecord({
        name: '/nested-routes/(route-groups)/b',
        path: new MatcherPatternPathStatic('/nested-routes/b'),
        components: {
          'default': () => import('nested-routes/(route-groups)/b.vue')
        },
        parent: __route_0,
      })

      export const resolver = createFixedResolver([
        __route_1,  // /nested-routes/a
        __route_2,  // /nested-routes/b
        __route_0,  // /nested-routes
      ])
      "
    `)
  })

  describe('group layout files', () => {
    mockWarn()

    function generate(files: string[]) {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      for (const file of files) tree.insert(file, file + '.vue')
      return generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        new ImportsMap(),
        new Map()
      )
    }

    it('warns when a group file and a group child have the same path', () => {
      generate(['(layout)', '(layout)/(home)'])
      expect('VUE_ROUTER_B0026').toHaveBeenWarnedTimes(1)
      expect('(layout)/_parent.vue').toHaveBeenWarned()
    })

    it('warns when a group file and an index child have the same path', () => {
      generate(['users/(layout)', 'users/(layout)/index'])
      expect('VUE_ROUTER_B0026').toHaveBeenWarnedTimes(1)
    })

    it('warns with nested groups', () => {
      generate(['(layout)', '(layout)/(nested)/(home)'])
      expect('VUE_ROUTER_B0026').toHaveBeenWarnedTimes(1)
    })

    it('does not warn with _parent', () => {
      generate(['(layout)/_parent', '(layout)/(home)', '(layout)/index'])
      expect('VUE_ROUTER_B0026').not.toHaveBeenWarned()
    })

    it('does not warn when children have a different path', () => {
      generate(['(layout)', '(layout)/about', '(layout)/[id]'])
      expect('VUE_ROUTER_B0026').not.toHaveBeenWarned()
    })
  })

  describe('route prioritization in resolver', () => {
    function getRouteOrderFromResolver(tree: TreeNode): string[] {
      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        new ImportsMap(),
        new Map()
      )

      // Extract the order from the resolver output
      const lines = resolver.split('\n').filter(line => line.includes('// /'))
      return lines.map(line => line.split('// ')[1] || '')
    }

    it('orders dot nested segments like folders', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insert('a/[x]', 'a/[x].vue')
      tree.insert('a.b', 'a.b.vue')
      tree.insert('a/[x]/[y]', 'a/[x]/[y].vue')
      tree.insert('a.[id].c', 'a.[id].c.vue')

      expect(getRouteOrderFromResolver(tree)).toEqual([
        '/a/b',
        '/a/:id/c',
        '/a/:x',
        '/a/:x/:y',
      ])
    })

    it('orders grouped routes as if the group was not there', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insert('(admin)/[id]', '(admin)/[id].vue')
      tree.insert('about', 'about.vue')
      tree.insert(
        'users/(auth)/(nested)/[id]',
        'users/(auth)/(nested)/[id].vue'
      )
      tree.insert('users/edit', 'users/edit.vue')

      expect(getRouteOrderFromResolver(tree)).toEqual([
        '/users/edit',
        '/about',
        '/users/:id',
        '/:id',
      ])
    })

    it('orders records based on specificity of paths', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      // static at root
      tree.insert('prefix', 'prefix.vue')

      // params in the end
      tree.insert('prefix/sub-end', 'prefix/sub-end.vue')
      tree.insert('prefix/sub-[id]', 'prefix/sub-[id].vue')
      // repeat can only be the whole segment
      // tree.insert('prefix/sub-[repeat]+', 'prefix/sub-[repeat]+.vue')
      tree.insert('prefix/sub-[[opt]]', 'prefix/sub-[[opt]].vue')
      // repeat can only be the whole segment
      // tree.insert('prefix/sub-[[optRepeat]]+', 'prefix/c/d.vue')
      tree.insert('prefix/[id]', 'prefix/[id].vue')
      tree.insert('prefix/[repeat]+', 'prefix/[repeat]+.vue')
      tree.insert('prefix/[[opt]]', 'prefix/[[opt]].vue')
      tree.insert('prefix/[[optRepeat]]+', 'prefix/[[optRepeat]]+.vue')
      tree.insert('[...splat]', '[...splat].vue')

      // params at root level
      tree.insert('[id]', '[id].vue')
      tree.insert('[[optional]]', '[[optional]].vue')
      tree.insert('prefix-[id]-suffix', 'prefix-[id]-suffix.vue')

      // params in the middle path parts
      tree.insert('prefix/[id]/suffix', 'prefix/[id]/suffix.vue')
      tree.insert('prefix/[[opt]]/suffix', 'prefix/[[opt]]/suffix.vue')
      tree.insert('prefix/[repeat]+/suffix', 'prefix/[repeat]+/suffix.vue')
      tree.insert(
        'prefix/[[optRepeat]]+/suffix',
        'prefix/[[optRepeat]]+/suffix.vue'
      )
      tree.insert('prefix/static/suffix', 'prefix/static/suffix.vue')
      // sub-segments
      tree.insert('prefix/[id]-end/suffix', 'prefix/[id]-end/suffix.vue')
      tree.insert('prefix/[[opt]]-end/suffix', 'prefix/[[opt]]-end/suffix.vue')
      tree.insert(
        'prefix/sub-[id]-end/suffix',
        'prefix/sub-[id]-end/suffix.vue'
      )
      tree.insert(
        'prefix/sub-[[opt]]-end/suffix',
        'prefix/sub-[[opt]]-end/suffix.vue'
      )
      tree.insert('prefix/sub-[id]/suffix', 'prefix/sub-[id]/suffix.vue')
      tree.insert('prefix/sub-[[opt]]/suffix', 'prefix/sub-[[opt]]/suffix.vue')

      expect(getRouteOrderFromResolver(tree)).toEqual([
        '/prefix/static/suffix',
        '/prefix/sub-end',
        '/prefix/sub-:id-end/suffix',
        '/prefix/sub-:id/suffix',
        '/prefix/sub-:id',
        '/prefix/sub-:opt?-end/suffix',
        '/prefix/sub-:opt?/suffix',
        '/prefix/sub-:opt?',
        '/prefix',
        '/prefix/:id-end/suffix',
        '/prefix/:id/suffix',
        '/prefix/:id',
        '/prefix/:opt?-end/suffix',
        '/prefix/:opt?/suffix',
        '/prefix/:opt?',
        '/prefix/:repeat+/suffix',
        '/prefix/:repeat+',
        '/prefix/:optRepeat*/suffix',
        '/prefix/:optRepeat*',
        '/prefix-:id-suffix',
        '/:id',
        // one should never have both a regular id and an optional id in the same position
        // because the optional one will never match
        '/:optional?',
        '/:splat(.*)',
      ])
    })

    it.todo('warns on invalid repeatable params')
  })

  it('strips off empty parent records', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const importsMap = new ImportsMap()
    // we want /a and /b/c but not /b
    tree.insert('a', 'a.vue')
    tree.insert('b/c', 'b/c.vue')
    tree.insert('b/c/d', 'b/c/d.vue')
    tree.insert('b/e/f', 'b/c/f.vue')
    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map()
    )

    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/a',
        path: new MatcherPatternPathStatic('/a'),
        components: {
          'default': () => import('a.vue')
        },
      })

      const __route_1 = normalizeRouteRecord({
        name: '/b/c',
        path: new MatcherPatternPathStatic('/b/c'),
        components: {
          'default': () => import('b/c.vue')
        },
      })
      const __route_2 = normalizeRouteRecord({
        name: '/b/c/d',
        path: new MatcherPatternPathStatic('/b/c/d'),
        components: {
          'default': () => import('b/c/d.vue')
        },
        parent: __route_1,
      })
      const __route_3 = normalizeRouteRecord({
        name: '/b/e/f',
        path: new MatcherPatternPathStatic('/b/e/f'),
        components: {
          'default': () => import('b/c/f.vue')
        },
      })

      export const resolver = createFixedResolver([
        __route_2,  // /b/c/d
        __route_3,  // /b/e/f
        __route_1,  // /b/c
        __route_0,  // /a
      ])
      "
    `)
  })

  it('keeps non matchable parent records with name: false', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('a', 'a.vue').value.setEditOverride('name', false)
    tree.insert('a/index', 'a/index.vue')
    tree.insert('a/b', 'a/b.vue')

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )
    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        /* (removed) name: false */
        path: new MatcherPatternPathStatic('/a'),
        components: {
          'default': () => import('a.vue')
        },
      })
      const __route_1 = normalizeRouteRecord({
        name: '/a/',
        path: __route_0.path,
        components: {
          'default': () => import('a/index.vue')
        },
        parent: __route_0,
      })
      const __route_2 = normalizeRouteRecord({
        name: '/a/b',
        path: new MatcherPatternPathStatic('/a/b'),
        components: {
          'default': () => import('a/b.vue')
        },
        parent: __route_0,
      })

      export const resolver = createFixedResolver([
        __route_2,  // /a/b
        __route_1,  // /a
      ])
      "
    `)
  })

  it('retains parent chain when skipping empty intermediate nodes', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    // Create a meaningful parent
    tree.insert('a', 'a.vue')
    // Create a deeply nested child with empty intermediate nodes b and c
    tree.insert('a/b/c/e', 'a/b/c/e.vue')
    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/a',
        path: new MatcherPatternPathStatic('/a'),
        components: {
          'default': () => import('a.vue')
        },
      })
      const __route_1 = normalizeRouteRecord({
        name: '/a/b/c/e',
        path: new MatcherPatternPathStatic('/a/b/c/e'),
        components: {
          'default': () => import('a/b/c/e.vue')
        },
        parent: __route_0,
      })

      export const resolver = createFixedResolver([
        __route_1,  // /a/b/c/e
        __route_0,  // /a
      ])
      "
    `)
  })

  it('preserves parent nodes with meta data', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    // Create a nested route
    tree.insert('a/b/c', 'a/b/c.vue')
    // Add meta to the intermediate b node (no components, but has meta)
    const aNode = tree.children.get('a')!
    const bNode = aNode.children.get('b')!
    bNode.value.setEditOverride('meta', { requiresAuth: true })

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        /* (internal) name: '/a/b' */
        meta: {
          "requiresAuth": true
        },
      })
      const __route_1 = normalizeRouteRecord({
        name: '/a/b/c',
        path: new MatcherPatternPathStatic('/a/b/c'),
        components: {
          'default': () => import('a/b/c.vue')
        },
        parent: __route_0,
      })

      export const resolver = createFixedResolver([
        __route_1,  // /a/b/c
      ])
      "
    `)
  })

  it('includes meta in route records with components', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    // Create a route with both component and meta
    tree.insert('users', 'users.vue')
    const usersNode = tree.children.get('users')!
    usersNode.value.setEditOverride('meta', {
      requiresAuth: true,
      title: 'Users',
    })

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/users',
        path: new MatcherPatternPathStatic('/users'),
        meta: {
          "requiresAuth": true,
          "title": "Users"
        },
        components: {
          'default': () => import('users.vue')
        },
      })

      export const resolver = createFixedResolver([
        __route_0,  // /users
      ])
      "
    `)
  })

  it('handles definePage imports correctly', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    // Create a route with a component
    tree.insert('profile', 'profile.vue')
    const profileNode = tree.children.get('profile')!

    // Mark it as having definePage with runtime properties (this would normally be set by the plugin when parsing the file)
    profileNode.setDefinePageImport('profile.vue', true)

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toMatchInlineSnapshot(`
      "

      const __route_0 = normalizeRouteRecord(
        _mergeRouteRecordViews(
          {
            name: '/profile',
            path: new MatcherPatternPathStatic('/profile'),
            components: {
              'default': () => import('profile.vue')
            },
          },
          {
            'default': _definePage_default_0,
          }
        )
      )


      export const resolver = createFixedResolver([
        __route_0,  // /profile
      ])
      "
    `)
  })

  it('merges build-time edits after the definePage data', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const profileNode = tree.insert('profile', 'profile.vue')
    profileNode.value.addEditOverride({ meta: { title: 'edit' } })
    profileNode.setDefinePageImport('profile.vue', true)

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toContain(`    },\n    {"meta":{"title":"edit"}}\n  )`)
  })

  it('only imports definePage for files that need it in named views', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('dashboard', 'dashboard.vue')
    tree.insert('dashboard@sidebar', 'dashboard@sidebar.vue')
    const dashboardNode = tree.children.get('dashboard')!

    // Only the default view has definePage with runtime properties (e.g. meta)
    dashboardNode.setDefinePageImport('dashboard.vue', true)

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    // Should only import ?definePage for dashboard.vue, not dashboard@sidebar.vue
    expect(resolver).toContain('_definePage_default_')
    expect(resolver).not.toContain('_definePage_sidebar_')
  })

  it('generates valid definePage imports for any named view name', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('dashboard', 'dashboard.vue')
    const dashboardNode = tree.insert(
      'dashboard@side-bar',
      'dashboard@side-bar.vue'
    )
    dashboardNode.setDefinePageImport('dashboard@side-bar.vue', true)

    const importsMap = new ImportsMap()
    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map()
    )

    expect(importsMap.toString()).toContain(
      `import _definePage_side_2d_bar_0 from 'dashboard@side-bar.vue?definePage&vue&lang.tsx'`
    )
    expect(resolver).toContain(`'side-bar': _definePage_side_2d_bar_0,`)
  })

  it('indexes definePage imports by view name', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const dashboardNode = tree.insert('dashboard', 'dashboard.vue')
    tree.insert('dashboard@sidebar', 'dashboard@sidebar.vue')
    dashboardNode.setDefinePageImport('dashboard.vue', true)
    dashboardNode.setDefinePageImport('dashboard@sidebar.vue', true)

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toContain(`_mergeRouteRecordViews(`)
    expect(resolver).toContain(`'default': _definePage_default_0,`)
    expect(resolver).toContain(`'sidebar': _definePage_sidebar_1,`)
  })

  it('emits the static props of each view', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree
      .insert('dashboard', 'dashboard.vue')
      .setCustomRouteBlock('dashboard.vue', { props: true })
    tree.insert('dashboard@sidebar', 'dashboard@sidebar.vue')

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toContain(`props: { 'default': true },`)
    expect(resolver).not.toContain('_definePage_')
  })

  it('includes query property in route records with query params', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('search', 'search.vue')
    const searchNode = tree.children.get('search')!

    // Add query params
    searchNode.value.setEditOverride('params', {
      query: {
        q: {},
        limit: { parser: 'int' },
      },
    })

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/search',
        path: new MatcherPatternPathStatic('/search'),
        query: [
          new MatcherPatternQueryParam('q', 'q', 'value'),
          new MatcherPatternQueryParam('limit', 'limit', 'value', PARAM_PARSER_INT)
        ],
        components: {
          'default': () => import('search.vue')
        },
      })

      export const resolver = createFixedResolver([
        __route_0,  // /search
      ])
      "
    `)
  })

  it('encodes special characters in route resolver paths', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('my page', 'my page.vue')
    tree.insert('users/hello world', 'users/hello world.vue')
    tree.insert('café', 'café.vue')

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toMatchSnapshot()
  })

  it('does not encode RFC 3986 valid path characters', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)

    // @ character (common in profile/user routes)
    tree.insert('@profile', '@profile.vue')
    tree.insert('user@domain', 'user@domain.vue')

    // Other valid sub-delimiters
    tree.insert('hello!', 'hello!.vue')
    tree.insert("it's-fine", "it's-fine.vue")
    tree.insert('item(1)', 'item(1).vue')
    tree.insert('foo*bar', 'foo*bar.vue')

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      new ImportsMap(),
      new Map()
    )

    expect(resolver).toMatchSnapshot()
  })

  it('handles multiple nested groups', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const importsMap = new ImportsMap()

    // Layout for [username]
    tree.insert('[username]/_parent', '[username]/_parent.vue')
    // Nested groups under [username] - user home page
    tree.insert(
      '[username]/(user-home)/(user-home)',
      '[username]/(user-home)/(user-home).vue'
    )
    // layout for the home only
    tree.insert(
      '[username]/(user-home)/_parent',
      '[username]/(user-home)/_parent.vue'
    )
    // Different group structure - user settings
    tree.insert(
      '[username]/(user-settings)/settings',
      '[username]/(user-settings)/settings.vue'
    )
    // layout for settings
    tree.insert(
      '[username]/(user-settings)/_parent',
      '[username]/(user-settings)/_parent.vue'
    )
    // Another nested group - user posts
    tree.insert(
      '[username]/(user-posts)/posts/(posts-list)',
      '[username]/(user-posts)/posts/(posts-list).vue'
    )

    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map()
    )

    expect(resolver).toMatchSnapshot()
  })

  describe('path overrides', () => {
    it('builds the matcher regexp from an absolute path override', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('shop/[id]', 'shop/[id].vue')
      node.value.setOverride('shop/[id]', { path: '/store/:slug' })

      expect(
        generateRouteResolver(
          tree,
          DEFAULT_OPTIONS,
          new ImportsMap(),
          new Map()
        )
        // FIXME: should the name change and be similar to the path?
      ).toMatchInlineSnapshot(`
        "
        const __route_0 = normalizeRouteRecord({
          name: '/shop/[id]',
          path: new MatcherPatternPathDynamic(
            /^\\/store\\/([^/]+?)$/,
            {
              slug: [/* no parser */],
            },
            ["store",1],
            /* trailingSlash */
          ),
          components: {
            'default': () => import('shop/[id].vue')
          },
        })

        export const resolver = createFixedResolver([
          __route_0,  // /store/:slug
        ])
        "
      `)
    })

    it('unescapes a static path override', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('foo', 'foo.vue')
      node.value.setOverride('foo', { path: '/foo\\:bar' })

      expect(
        generateRouteResolver(
          tree,
          DEFAULT_OPTIONS,
          new ImportsMap(),
          new Map()
        )
      ).toContain(`new MatcherPatternPathStatic('/foo:bar')`)
    })

    it.each([
      ['users/index', undefined],
      ['users/settings', ''],
    ])('sorts an empty child before its parent (%s %s)', (file, path) => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insert('users', 'users.vue')
      const node = tree.insert(file, file + '.vue')
      if (path != null) node.value.setOverride(file, { path })

      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        new ImportsMap(),
        new Map()
      )
      expect(resolver.slice(resolver.indexOf('createFixedResolver([')))
        .toMatchInlineSnapshot(`
        "createFixedResolver([
          __route_1,  // /users
          __route_0,  // /users
        ])
        "
      `)
    })
  })

  describe('aliases', () => {
    it('copies the children of an aliased parent under the alias', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree
        .insert('users', 'users.vue')
        .setCustomRouteBlock('users.vue', { alias: ['/people'] })
      tree.insert('users/index', 'users/index.vue')

      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        new ImportsMap(),
        new Map()
      )

      expect(resolver).toMatchInlineSnapshot(`
        "
        const __route_0 = normalizeRouteRecord({
          name: '/users',
          path: new MatcherPatternPathStatic('/users'),
          components: {
            'default': () => import('users.vue')
          },
        })
        const __route_1 = normalizeRouteRecord({
          ...__route_0,
          path: new MatcherPatternPathStatic('/people'),
          aliasOf: __route_0,
        })
        const __route_2 = normalizeRouteRecord({
          name: '/users/',
          path: __route_0.path,
          components: {
            'default': () => import('users/index.vue')
          },
          parent: __route_0,
        })
        const __route_3 = normalizeRouteRecord({
          ...__route_2,
          path: __route_1.path,
          parent: __route_1,
          aliasOf: __route_2,
        })

        export const resolver = createFixedResolver([
          __route_2,  // /users
          __route_3,  // /people
          __route_0,  // /users
          __route_1,  // /people
        ])
        "
      `)
    })

    it('generates alias records for static alias paths', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const importsMap = new ImportsMap()
      const node = tree.insert('users', 'users.vue')
      node.setCustomRouteBlock('users.vue', { alias: ['/people'] })

      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        importsMap,
        new Map()
      )

      expect(resolver).toMatchInlineSnapshot(`
        "
        const __route_0 = normalizeRouteRecord({
          name: '/users',
          path: new MatcherPatternPathStatic('/users'),
          components: {
            'default': () => import('users.vue')
          },
        })
        const __route_1 = normalizeRouteRecord({
          ...__route_0,
          path: new MatcherPatternPathStatic('/people'),
          aliasOf: __route_0,
        })

        export const resolver = createFixedResolver([
          __route_0,  // /users
          __route_1,  // /people
        ])
        "
      `)
    })

    it('generates alias records for dynamic alias paths', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const importsMap = new ImportsMap()
      const node = tree.insert('users/[id]', 'users/[id].vue')
      node.setCustomRouteBlock('users/[id].vue', {
        alias: ['/people/:id'],
      })

      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        importsMap,
        new Map()
      )

      expect(resolver).toContain('aliasOf: __route_0')
      expect(resolver).toContain('MatcherPatternPathDynamic')
      expect(resolver).toContain('/people/')
    })

    it('does not add a static part before a leading param of an alias', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      // `/1-x` matches both, the more specific route must come first
      tree.insert('[id]-x', '[id]-x.vue')
      const node = tree.insert('users', 'users.vue')
      node.setCustomRouteBlock('users.vue', { alias: ['/:slug'] })

      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        new ImportsMap(),
        new Map()
      )

      const list = resolver.slice(resolver.indexOf('createFixedResolver(['))
      expect(list.indexOf('// /:id-x')).toBeLessThan(list.indexOf('// /:slug'))
      expect(resolver).toContain('[1],')
    })

    it('generates multiple alias records', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const importsMap = new ImportsMap()
      const node = tree.insert('users', 'users.vue')
      node.setCustomRouteBlock('users.vue', {
        alias: ['/people', '/members'],
      })

      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        importsMap,
        new Map()
      )

      expect(resolver).toContain('aliasOf: __route_0')
      expect(resolver).toContain(
        "path: new MatcherPatternPathStatic('/people')"
      )
      expect(resolver).toContain(
        "path: new MatcherPatternPathStatic('/members')"
      )
      // original + 2 aliases = 3 route entries in the resolver
      const routeEntries = resolver
        .split('\n')
        .filter(l => l.trim().startsWith('__route_'))
      expect(routeEntries).toHaveLength(3)
    })

    it('alias records are included in the resolver array', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const importsMap = new ImportsMap()
      const node = tree.insert('users', 'users.vue')
      node.setCustomRouteBlock('users.vue', { alias: ['/people'] })

      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        importsMap,
        new Map()
      )

      // Both records should be in the createFixedResolver array
      expect(resolver).toMatch(/createFixedResolver\(\[[\s\S]*__route_0/)
      expect(resolver).toMatch(/createFixedResolver\(\[[\s\S]*__route_1/)
    })
  })

  describe('param parser filtering', () => {
    type ParamParserEntry = NonNullable<ReturnType<ParamParserRegistry['get']>>
    const uuidEntry: ParamParserEntry = {
      filePath: '/abs/parsers/uuid',
    }
    const slugEntry: ParamParserEntry = {
      filePath: '/abs/parsers/slug',
    }

    it('omits imports and normalized declarations for unused parsers', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insert('users/[id=uuid]', 'users/[id=uuid].vue')

      const importsMap = new ImportsMap()
      const paramParsersMap: ParamParserRegistry = new Map([
        ['uuid', uuidEntry],
        ['slug', slugEntry],
      ])

      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        importsMap,
        paramParsersMap
      )

      expect(resolver).toContain('_normalized_PARAM_PARSER__uuid')
      expect(resolver).not.toContain('PARAM_PARSER__slug')
      expect(resolver).not.toContain('_normalized_PARAM_PARSER__slug')

      const imports = importsMap.toString()
      expect(imports).toContain("from '/abs/parsers/uuid'")
      expect(imports).not.toContain("from '/abs/parsers/slug'")
    })

    it('omits all parser imports when no route references any parser', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insert('users/[id]', 'users/[id].vue')

      const importsMap = new ImportsMap()
      const paramParsersMap: ParamParserRegistry = new Map([
        ['uuid', uuidEntry],
        ['slug', slugEntry],
      ])

      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        importsMap,
        paramParsersMap
      )

      expect(resolver).not.toContain('_normalizeParamParser')
      expect(resolver).not.toContain('PARAM_PARSER__uuid')
      expect(resolver).not.toContain('PARAM_PARSER__slug')

      const imports = importsMap.toString()
      expect(imports).not.toContain('_normalizeParamParser')
      expect(imports).not.toContain("from '/abs/parsers/uuid'")
      expect(imports).not.toContain("from '/abs/parsers/slug'")
    })

    it('detects parsers referenced from query params', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('search', 'search.vue')
      node.setCustomRouteBlock('search.vue', {
        params: { query: { id: 'uuid' } },
      })

      const importsMap = new ImportsMap()
      const paramParsersMap: ParamParserRegistry = new Map([
        ['uuid', uuidEntry],
        ['slug', slugEntry],
      ])

      const resolver = generateRouteResolver(
        tree,
        DEFAULT_OPTIONS,
        importsMap,
        paramParsersMap
      )

      expect(resolver).toContain('_normalized_PARAM_PARSER__uuid')
      expect(resolver).not.toContain('_normalized_PARAM_PARSER__slug')
    })
  })
})

describe('generated hash params', () => {
  function generateHash(options: string | CustomRouteBlockHashParamOptions) {
    const node = createRootTreeNode(DEFAULT_OPTIONS).insert('page', 'page.vue')
    node.value.setEditOverride('params', { hash: { section: options } })
    return generateRouteRecordHash({
      node,
      importsMap: new ImportsMap(),
      paramParsersMap: new Map(),
    })
  }

  it('generates a hash param without options', () => {
    expect(generateHash('section')).toMatchInlineSnapshot(
      `"hash: new MatcherPatternHashParam('section'),"`
    )
  })

  it('generates native parsers', () => {
    expect(generateHash({ parser: 'int' })).toMatchInlineSnapshot(
      `"hash: new MatcherPatternHashParam('section', PARAM_PARSER_INT),"`
    )
    expect(generateHash({ parser: 'bool' })).toMatchInlineSnapshot(
      `"hash: new MatcherPatternHashParam('section', PARAM_PARSER_BOOL),"`
    )
  })

  it('generates required and default options', () => {
    expect(generateHash({ required: true })).toMatchInlineSnapshot(
      `"hash: new MatcherPatternHashParam('section', {}, undefined, true),"`
    )
    expect(generateHash({ default: "'overview'" })).toMatchInlineSnapshot(
      `"hash: new MatcherPatternHashParam('section', {}, 'overview'),"`
    )
    expect(
      generateHash({ parser: 'int', default: '() => 42' })
    ).toMatchInlineSnapshot(
      `"hash: new MatcherPatternHashParam('section', PARAM_PARSER_INT, () => 42),"`
    )
  })

  it('includes the hash param and a custom parser in the resolver', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const node = tree.insert('page', 'page.vue')
    node.value.setEditOverride('params', {
      hash: { section: { parser: 'section', required: true } },
    })
    const importsMap = new ImportsMap()
    const resolver = generateRouteResolver(
      tree,
      DEFAULT_OPTIONS,
      importsMap,
      new Map([
        [
          'section',
          {
            filePath: '/src/params/section.ts',
            isRaw: true,
          },
        ],
      ])
    )

    expect(resolver).toMatchInlineSnapshot(`
      "
      const _normalized_PARAM_PARSER__section = _normalizeParamParser(PARAM_PARSER__section)

      const __route_0 = normalizeRouteRecord({
        name: '/page',
        path: new MatcherPatternPathStatic('/page'),
        hash: new MatcherPatternHashParam('section', _normalized_PARAM_PARSER__section, undefined, true),
        components: {
          'default': () => import('page.vue')
        },
      })

      export const resolver = createFixedResolver([
        __route_0,  // /page
      ])
      "
    `)
    expect(importsMap.toString()).toContain('MatcherPatternHashParam')
    expect(importsMap.toString()).toContain("from '/src/params/section.ts'")
  })
})

describe('path params custom regexp', () => {
  it('uses the custom regexp in the generated path matcher', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree
      .insert('orgs/[org]', 'orgs/[org].vue')
      .setCustomRouteBlock('orgs/[org].vue', {
        params: { path: { org: { re: '@\\w+' } } },
      })
    tree
      .insert('tags/[tags]+', 'tags/[tags]+.vue')
      .setCustomRouteBlock('tags/[tags]+.vue', {
        params: { path: { tags: { re: '[a-z]+' } } },
      })

    expect(
      generateRouteResolver(tree, DEFAULT_OPTIONS, new ImportsMap(), new Map())
    ).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/orgs/[org]',
        path: new MatcherPatternPathDynamic(
          /^\\/orgs\\/(@\\w+)$/,
          {
            org: [/* no parser */],
          },
          ["orgs",2],
          /* trailingSlash */
        ),
        components: {
          'default': () => import('orgs/[org].vue')
        },
      })

      const __route_1 = normalizeRouteRecord({
        name: '/tags/[tags]+',
        path: new MatcherPatternPathDynamic(
          /^\\/tags\\/((?:[a-z]+)(?:\\/(?:[a-z]+))*)$/,
          {
            tags: [/* no parser */, /* repeatable: */ true],
          },
          ["tags",2],
          /* trailingSlash */
        ),
        components: {
          'default': () => import('tags/[tags]+.vue')
        },
      })

      export const resolver = createFixedResolver([
        __route_0,  // /orgs/:org
        __route_1,  // /tags/:tags+
      ])
      "
    `)
  })
})

describe('trailingSlash', () => {
  function generate(trailingSlash: 'always' | 'ignore') {
    const options = resolveOptions({ trailingSlash, caseSensitive: true })
    const tree = createRootTreeNode(options)
    tree.insert('index', 'index.vue')
    tree.insert('users', 'users.vue')
    tree.insert('users/[id]', 'users/[id].vue')
    tree.insert('[...path]', '[...path].vue')
    return generateRouteResolver(tree, options, new ImportsMap(), new Map())
  }

  it('always requires a trailing slash', () => {
    expect(generate('always')).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/',
        path: new MatcherPatternPathStatic('/'),
        components: {
          'default': () => import('index.vue')
        },
      })

      const __route_1 = normalizeRouteRecord({
        name: '/[...path]',
        path: new MatcherPatternPathDynamic(
          /^\\/(.*)$/,
          {
            path: [/* no parser */],
          },
          [0],
          null,
        ),
        components: {
          'default': () => import('[...path].vue')
        },
      })

      const __route_2 = normalizeRouteRecord({
        name: '/users',
        path: new MatcherPatternPathStatic('/users/'),
        components: {
          'default': () => import('users.vue')
        },
      })
      const __route_3 = normalizeRouteRecord({
        name: '/users/[id]',
        path: new MatcherPatternPathDynamic(
          /^\\/users\\/([^/]+?)\\/$/,
          {
            id: [/* no parser */],
          },
          ["users",1],
          true,
        ),
        components: {
          'default': () => import('users/[id].vue')
        },
        parent: __route_2,
      })

      export const resolver = createFixedResolver([
        __route_2,  // /users
        __route_0,  // /
        __route_3,  // /users/:id
        __route_1,  // /:path(.*)
      ])
      "
    `)
  })

  it('omits default args of a static path', () => {
    const options = resolveOptions({
      trailingSlash: 'ignore',
      caseSensitive: false,
    })
    const tree = createRootTreeNode(options)
    tree.insert('index', 'index.vue')
    tree.insert('users', 'users.vue')
    const code = generateRouteResolver(
      tree,
      options,
      new ImportsMap(),
      new Map()
    )
    expect(code).toContain(`new MatcherPatternPathStatic('/'),`)
    expect(code).toContain(
      `new MatcherPatternPathStatic('/users', true, null),`
    )
  })

  it('ignores the trailing slash', () => {
    expect(generate('ignore')).toMatchInlineSnapshot(`
      "
      const __route_0 = normalizeRouteRecord({
        name: '/',
        path: new MatcherPatternPathStatic('/'),
        components: {
          'default': () => import('index.vue')
        },
      })

      const __route_1 = normalizeRouteRecord({
        name: '/[...path]',
        path: new MatcherPatternPathDynamic(
          /^\\/(.*)$/,
          {
            path: [/* no parser */],
          },
          [0],
          null,
        ),
        components: {
          'default': () => import('[...path].vue')
        },
      })

      const __route_2 = normalizeRouteRecord({
        name: '/users',
        path: new MatcherPatternPathStatic('/users', false, null),
        components: {
          'default': () => import('users.vue')
        },
      })
      const __route_3 = normalizeRouteRecord({
        name: '/users/[id]',
        path: new MatcherPatternPathDynamic(
          /^\\/users\\/([^/]+?)\\/?$/,
          {
            id: [/* no parser */],
          },
          ["users",1],
          null,
        ),
        components: {
          'default': () => import('users/[id].vue')
        },
        parent: __route_2,
      })

      export const resolver = createFixedResolver([
        __route_2,  // /users
        __route_0,  // /
        __route_3,  // /users/:id
        __route_1,  // /:path(.*)
      ])
      "
    `)
  })
})
