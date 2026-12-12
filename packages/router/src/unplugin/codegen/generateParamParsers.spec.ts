import { afterEach, beforeEach, describe, expect, it, test, vi } from 'vitest'
import {
  warnMissingParamParsers,
  collectMissingParamParsers,
  collectUsedParamParserNames,
  generateParamParsersTypesDeclarations,
  generateParamsTypes,
  generateParamParserOptions,
  generatePathParamsOptions,
  generateCustomParamParsersList,
  generateNormalizedParamParsersDeclarations,
  isRawParamParserSource,
  scanParamParserFiles,
  type ParamParsersMap,
} from './generateParamParsers'
import { createRootTreeNode } from '../core/tree'
import { DEFAULT_PARAM_PARSERS_OPTIONS, resolveOptions } from '../options'
import { ImportsMap } from '../core/utils'
import type { TreePathParam } from '../core/treeNodeValue'
import { mockWarn } from '../../tests/vitest-mock-warn'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const DEFAULT_OPTIONS = resolveOptions({})

describe('warnMissingParamParsers', () => {
  mockWarn()
  it('shows no warnings for routes without param parsers', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users', 'users.vue')
    tree.insert('posts/[id]', 'posts/[id].vue')

    const paramParsers: ParamParsersMap = new Map()

    warnMissingParamParsers(tree, paramParsers)
  })

  it('shows no warnings for native parsers', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/[id=int]', 'users/[id=int].vue')
    tree.insert('posts/[active=bool]', 'posts/[active=bool].vue')
    tree.insert('blog/[slug=string]', 'blog/[slug=string].vue')

    const paramParsers: ParamParsersMap = new Map()

    warnMissingParamParsers(tree, paramParsers)
  })

  it('warns for missing custom parsers', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/[id=uuid]', 'users/[id=uuid].vue')

    const paramParsers: ParamParsersMap = new Map()

    warnMissingParamParsers(tree, paramParsers)

    expect(
      'Parameter parser "uuid" not found for route "/users/:id".'
    ).toHaveBeenWarned()
  })

  it('shows no warnings when custom parsers exist in map', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/[id=uuid]', 'users/[id=uuid].vue')

    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
    ])

    warnMissingParamParsers(tree, paramParsers)
  })
})

describe('collectMissingParamParsers', () => {
  it('returns file paths relative to the root', () => {
    const tree = createRootTreeNode(resolveOptions({ root: '/app' }))
    tree.insert('users/[id=uuid]', '/app/src/pages/users/[id=uuid].vue')

    expect(collectMissingParamParsers(tree, new Map())).toEqual([
      {
        parser: 'uuid',
        routePath: '/users/:id',
        filePaths: ['src/pages/users/[id=uuid].vue'],
      },
    ])
  })

  it('returns empty array for routes without param parsers', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users', 'users.vue')
    tree.insert('posts/[id]', 'posts/[id].vue')

    const paramParsers: ParamParsersMap = new Map()

    const result = collectMissingParamParsers(tree, paramParsers)
    expect(result).toEqual([])
  })

  it('returns empty array for native parsers', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/[id=int]', 'users/[id=int].vue')
    tree.insert('posts/[active=bool]', 'posts/[active=bool].vue')
    tree.insert('blog/[slug=string]', 'blog/[slug=string].vue')

    const paramParsers: ParamParsersMap = new Map()

    const result = collectMissingParamParsers(tree, paramParsers)
    expect(result).toEqual([])
  })

  it('collects missing custom parsers with route and file info', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/[id=uuid]', 'users/[id=uuid].vue')

    const paramParsers: ParamParsersMap = new Map()

    const result = collectMissingParamParsers(tree, paramParsers)
    expect(result).toEqual([
      {
        parser: 'uuid',
        routePath: '/users/:id',
        filePaths: ['users/[id=uuid].vue'],
      },
    ])
  })

  it('returns empty array when custom parsers exist in map', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/[id=uuid]', 'users/[id=uuid].vue')

    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
    ])

    const result = collectMissingParamParsers(tree, paramParsers)
    expect(result).toEqual([])
  })

  it('collects multiple missing parsers from different routes', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/[id=uuid]', 'users/[id=uuid].vue')
    tree.insert('posts/[slug=slug]', 'posts/[slug=slug].vue')

    const paramParsers: ParamParsersMap = new Map()

    const result = collectMissingParamParsers(tree, paramParsers)
    expect(result).toHaveLength(2)
    expect(result).toContainEqual({
      parser: 'uuid',
      routePath: '/users/:id',
      filePaths: ['users/[id=uuid].vue'],
    })
    expect(result).toContainEqual({
      parser: 'slug',
      routePath: '/posts/:slug',
      filePaths: ['posts/[slug=slug].vue'],
    })
  })
})

describe('collectUsedParamParserNames', () => {
  it('returns an empty set when no route references a parser', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users', 'users.vue')
    tree.insert('posts/[id]', 'posts/[id].vue')

    expect(collectUsedParamParserNames(tree).size).toBe(0)
  })

  it('collects parser names from path params', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/[id=uuid]', 'users/[id=uuid].vue')
    tree.insert('posts/[slug=slug]', 'posts/[slug=slug].vue')

    expect(collectUsedParamParserNames(tree)).toEqual(new Set(['uuid', 'slug']))
  })

  it('includes native parser names', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/[id=int]', 'users/[id=int].vue')

    expect(collectUsedParamParserNames(tree)).toEqual(new Set(['int']))
  })

  it('collects parser names from query params', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const node = tree.insert('search', 'search.vue')
    node.setCustomRouteBlock('search.vue', {
      params: { query: { id: 'uuid' } },
    })

    expect(collectUsedParamParserNames(tree)).toEqual(new Set(['uuid']))
  })

  it('deduplicates parsers referenced multiple times', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/[id=uuid]', 'users/[id=uuid].vue')
    tree.insert('teams/[id=uuid]', 'teams/[id=uuid].vue')

    expect(collectUsedParamParserNames(tree)).toEqual(new Set(['uuid']))
  })
})

describe('generateParamParsersTypesDeclarations', () => {
  it('returns empty string for empty param parsers map', () => {
    const paramParsers: ParamParsersMap = new Map()
    const result = generateParamParsersTypesDeclarations(paramParsers)
    expect(result).toBe('')
  })

  it('generates single param parser type declaration', () => {
    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
    ])

    const result = generateParamParsersTypesDeclarations(paramParsers)
    expect(result).toBe(
      `type Param_uuid = _ExtractParamParserType<typeof import('./parsers/uuid').parser>`
    )
  })

  it('generates correct import path when parser is outside dts directory', () => {
    // This tests the case where dts is in a subfolder (e.g., types/typed-router.d.ts)
    // and parsers are at project root (e.g., parsers/uuid.ts)
    // The relativePath should be computed relative to the dts directory
    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: '../parsers/uuid',
          absolutePath: '/project/parsers/uuid',
        },
      ],
    ])

    const result = generateParamParsersTypesDeclarations(paramParsers)
    expect(result).toBe(
      `type Param_uuid = _ExtractParamParserType<typeof import('../parsers/uuid').parser>`
    )
  })

  it('generates multiple param parsers type declarations', () => {
    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
      [
        'slug',
        {
          name: 'slug',
          typeName: 'Param_slug',
          relativePath: 'parsers/slug',
          absolutePath: '/path/to/parsers/slug',
        },
      ],
    ])

    const result = generateParamParsersTypesDeclarations(paramParsers)
    expect(result).toMatchInlineSnapshot(`
      "type Param_slug = _ExtractParamParserType<typeof import('./parsers/slug').parser>
      type Param_uuid = _ExtractParamParserType<typeof import('./parsers/uuid').parser>"
    `)
  })
})

describe('generateParamsTypes', () => {
  it('returns null for params without parsers', () => {
    const params: TreePathParam[] = [
      {
        type: 'path',
        paramName: 'id',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: null,
      },
    ]
    const paramParsers: ParamParsersMap = new Map()

    const result = generateParamsTypes(params, paramParsers)
    expect(result).toEqual([null])
  })

  it('returns correct type names for custom parsers', () => {
    const params: TreePathParam[] = [
      {
        type: 'path',
        paramName: 'id',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: 'uuid',
      },
    ]
    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
    ])

    const result = generateParamsTypes(params, paramParsers)
    expect(result).toEqual(['Param_uuid'])
  })

  it('returns correct types for native parsers', () => {
    const params: TreePathParam[] = [
      {
        type: 'path',
        paramName: 'id',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: 'int',
      },
      {
        type: 'path',
        paramName: 'active',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: 'bool',
      },
      {
        type: 'path',
        paramName: 'slug',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: 'string',
      },
    ]
    const paramParsers: ParamParsersMap = new Map()

    const result = generateParamsTypes(params, paramParsers)
    expect(result).toEqual(['number', 'boolean', 'string'])
  })

  it('handles mixed params with and without parsers', () => {
    const params: TreePathParam[] = [
      {
        type: 'path',
        paramName: 'id',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: 'uuid',
      },
      {
        type: 'path',
        paramName: 'page',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: null,
      },
      {
        type: 'path',
        paramName: 'count',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: 'int',
      },
    ]
    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
    ])

    const result = generateParamsTypes(params, paramParsers)
    expect(result).toEqual(['Param_uuid', null, 'number'])
  })
})

describe('generateParamParserOptions', () => {
  it('returns empty string for param without parser', () => {
    const param: TreePathParam = {
      type: 'path',
      paramName: 'id',
      modifier: '',
      optional: false,
      repeatable: false,
      isSplat: false,
      re: null,
      parser: null,
    }
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map()

    const result = generateParamParserOptions(param, importsMap, paramParsers)
    expect(result).toBe('')
  })

  it('generates import and returns variable for custom parser', () => {
    const param: TreePathParam = {
      type: 'path',
      paramName: 'id',
      modifier: '',
      optional: false,
      repeatable: false,
      isSplat: false,
      re: null,
      parser: 'uuid',
    }
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
    ])

    const result = generateParamParserOptions(param, importsMap, paramParsers)
    expect(result).toBe('_normalized_PARAM_PARSER__uuid')
    // imports are no longer added by generateParamParserOptions for custom parsers
    // they are handled by generateNormalizedParamParsersDeclarations
  })

  it('generates correct import for native int parser', () => {
    const param: TreePathParam = {
      type: 'path',
      paramName: 'id',
      modifier: '',
      optional: false,
      repeatable: false,
      isSplat: false,
      re: null,
      parser: 'int',
    }
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map()

    const result = generateParamParserOptions(param, importsMap, paramParsers)
    expect(result).toBe('PARAM_PARSER_INT')
    expect(importsMap.toString()).toContain(
      `import { PARAM_PARSER_INT } from 'vue-router/experimental'`
    )
  })

  it('generates correct import for native bool parser', () => {
    const param: TreePathParam = {
      type: 'path',
      paramName: 'active',
      modifier: '',
      optional: false,
      repeatable: false,
      isSplat: false,
      re: null,
      parser: 'bool',
    }
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map()

    const result = generateParamParserOptions(param, importsMap, paramParsers)
    expect(result).toBe('PARAM_PARSER_BOOL')
    expect(importsMap.toString()).toContain(
      `import { PARAM_PARSER_BOOL } from 'vue-router/experimental'`
    )
  })

  it("returns empty string for native 'string' parser (treated as no parser)", () => {
    const param: TreePathParam = {
      type: 'path',
      paramName: 'slug',
      modifier: '',
      optional: false,
      repeatable: false,
      isSplat: false,
      re: null,
      parser: 'string',
    }
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map()

    const result = generateParamParserOptions(param, importsMap, paramParsers)
    expect(result).toBe('')
    expect(importsMap.toString()).not.toContain('PARAM_PARSER_STRING')
  })

  it("lets custom parser named 'string' override the native default", () => {
    const param: TreePathParam = {
      type: 'path',
      paramName: 'slug',
      modifier: '',
      optional: false,
      repeatable: false,
      isSplat: false,
      re: null,
      parser: 'string',
    }
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map([
      [
        'string',
        {
          name: 'string',
          typeName: 'Param_string',
          relativePath: 'parsers/string',
          absolutePath: '/path/to/parsers/string',
        },
      ],
    ])

    const result = generateParamParserOptions(param, importsMap, paramParsers)
    expect(result).toBe('_normalized_PARAM_PARSER__string')
  })

  it('returns empty string for missing parser', () => {
    const param: TreePathParam = {
      type: 'path',
      paramName: 'id',
      modifier: '',
      optional: false,
      repeatable: false,
      isSplat: false,
      re: null,
      parser: 'missing',
    }
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map()

    const result = generateParamParserOptions(param, importsMap, paramParsers)
    expect(result).toBe('')
  })
})

describe('generatePathParamsOptions', () => {
  it('returns empty object for empty params array', () => {
    const params: TreePathParam[] = []
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map()

    const result = generatePathParamsOptions(params, importsMap, paramParsers)
    expect(result).toBe(`{}`)
  })

  it('generates options for single param with parser', () => {
    const params: TreePathParam[] = [
      {
        type: 'path',
        paramName: 'id',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: 'int',
      },
    ]
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map()

    const result = generatePathParamsOptions(params, importsMap, paramParsers)
    expect(result).toContain('id: [PARAM_PARSER_INT]')
  })

  it('generates options for param without parser', () => {
    const params: TreePathParam[] = [
      {
        type: 'path',
        paramName: 'slug',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: null,
      },
    ]
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map()

    const result = generatePathParamsOptions(params, importsMap, paramParsers)
    expect(result).toContain('slug: [/* no parser */]')
  })

  it('includes repeatable and optional flags when present', () => {
    const params: TreePathParam[] = [
      {
        type: 'path',
        paramName: 'tags',
        modifier: '+',
        optional: false,
        repeatable: true,
        isSplat: false,
        re: null,
        parser: null,
      },
      {
        type: 'path',
        paramName: 'category',
        modifier: '?',
        optional: true,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: null,
      },
    ]
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map()

    const result = generatePathParamsOptions(params, importsMap, paramParsers)
    expect(result).toContain('tags: [/* no parser */, /* repeatable: */ true]')
    expect(result).toContain(
      'category: [/* no parser */, /* repeatable: false */, /* optional: */ true]'
    )
  })

  it('handles multiple params with different configurations', () => {
    const params: TreePathParam[] = [
      {
        type: 'path',
        paramName: 'id',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: 'uuid',
      },
      {
        type: 'path',
        paramName: 'page',
        modifier: '?',
        optional: true,
        repeatable: false,
        isSplat: false,
        re: null,
        parser: 'int',
      },
      {
        type: 'path',
        paramName: 'tags',
        modifier: '+',
        optional: false,
        repeatable: true,
        isSplat: false,
        re: null,
        parser: null,
      },
    ]
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
    ])

    const result = generatePathParamsOptions(params, importsMap, paramParsers)
    expect(result).toContain('id: [_normalized_PARAM_PARSER__uuid]')
    expect(result).toContain(
      'page: [PARAM_PARSER_INT, /* repeatable: false */, /* optional: */ true]'
    )
    expect(result).toContain('tags: [/* no parser */, /* repeatable: */ true]')
  })
})

describe('generateParamParserCustomType', () => {
  it('returns an empty array for an empty param parsers map', () => {
    const paramParsers: ParamParsersMap = new Map()
    const result = generateCustomParamParsersList(paramParsers)
    expect(result).toEqual([])
  })

  it('returns a single entry for one parser', () => {
    const paramParsers: ParamParsersMap = new Map([
      [
        'date',
        {
          name: 'date',
          typeName: 'Param_date',
          relativePath: 'parsers/date',
          absolutePath: '/path/to/parsers/date',
        },
      ],
    ])

    const result = generateCustomParamParsersList(paramParsers)
    expect(result).toEqual(["'date': { type: Param_date }"])
  })

  it('returns entries in alphabetical order', () => {
    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
      [
        'date',
        {
          name: 'date',
          typeName: 'Param_date',
          relativePath: 'parsers/date',
          absolutePath: '/path/to/parsers/date',
        },
      ],
    ])

    const result = generateCustomParamParsersList(paramParsers)
    expect(result).toEqual([
      "'date': { type: Param_date }",
      "'uuid': { type: Param_uuid }",
    ])
  })

  it('handles parser names with special characters correctly', () => {
    const paramParsers: ParamParsersMap = new Map([
      [
        'custom-parser',
        {
          name: 'customParser',
          typeName: 'Param_customParser',
          relativePath: 'parsers/custom-parser',
          absolutePath: '/path/to/parsers/custom-parser',
        },
      ],
    ])

    const result = generateCustomParamParsersList(paramParsers)
    expect(result).toEqual(["'custom-parser': { type: Param_customParser }"])
  })

  it('converts kebab-case filenames to valid camelCase identifiers', () => {
    // Setup: Param parsers with kebab-case filenames should have camelCase names
    const importsMap = new ImportsMap()
    const paramParsers: ParamParsersMap = new Map([
      [
        'user-id', // Map key is original kebab-case (used in routes like [id=user-id])
        {
          name: 'userId', // Converted to camelCase for identifiers
          typeName: 'Param_userId', // Valid TypeScript type name
          relativePath: 'parsers/user-id',
          absolutePath: '/path/to/parsers/user-id',
        },
      ],
      [
        'date-with-dashes',
        {
          name: 'dateWithDashes',
          typeName: 'Param_dateWithDashes',
          relativePath: 'parsers/date-with-dashes',
          absolutePath: '/path/to/parsers/date-with-dashes',
        },
      ],
    ])

    expect(generateParamParsersTypesDeclarations(paramParsers))
      .toMatchInlineSnapshot(`
        "type Param_dateWithDashes = _ExtractParamParserType<typeof import('./parsers/date-with-dashes').parser>
        type Param_userId = _ExtractParamParserType<typeof import('./parsers/user-id').parser>"
      `)

    const param: TreePathParam = {
      type: 'path',
      paramName: 'id',
      modifier: '',
      optional: false,
      repeatable: false,
      isSplat: false,
      re: null,
      parser: 'user-id', // Route uses original kebab-case name
    }
    expect(generateParamParserOptions(param, importsMap, paramParsers)).toBe(
      '_normalized_PARAM_PARSER__userId'
    ) // Generated variable is camelCase
    // imports are no longer added by generateParamParserOptions for custom parsers

    expect(generateCustomParamParsersList(paramParsers)).toEqual([
      "'date-with-dashes': { type: Param_dateWithDashes }",
      "'user-id': { type: Param_userId }",
    ])
  })
})

describe('generateNormalizedParamParsersDeclarations', () => {
  it('returns empty string for empty param parsers map', () => {
    const paramParsers: ParamParsersMap = new Map()
    const importsMap = new ImportsMap()
    const result = generateNormalizedParamParsersDeclarations(
      paramParsers,
      importsMap
    )
    expect(result).toBe('')
  })

  it('generates a const declaration for a single parser', () => {
    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
    ])
    const importsMap = new ImportsMap()
    const result = generateNormalizedParamParsersDeclarations(
      paramParsers,
      importsMap
    )
    expect(result).toBe(
      'const _normalized_PARAM_PARSER__uuid = _normalizeParamParser(PARAM_PARSER__uuid)'
    )
    expect(importsMap.toString()).toContain(
      `import { _normalizeParamParser } from 'vue-router/experimental'`
    )
    expect(importsMap.toString()).toContain(
      `import { parser as PARAM_PARSER__uuid } from '/path/to/parsers/uuid'`
    )
  })

  it('generates declarations for multiple parsers', () => {
    const paramParsers: ParamParsersMap = new Map([
      [
        'uuid',
        {
          name: 'uuid',
          typeName: 'Param_uuid',
          relativePath: 'parsers/uuid',
          absolutePath: '/path/to/parsers/uuid',
        },
      ],
      [
        'slug',
        {
          name: 'slug',
          typeName: 'Param_slug',
          relativePath: 'parsers/slug',
          absolutePath: '/path/to/parsers/slug',
        },
      ],
    ])
    const importsMap = new ImportsMap()
    const result = generateNormalizedParamParsersDeclarations(
      paramParsers,
      importsMap
    )
    expect(result).toContain(
      'const _normalized_PARAM_PARSER__uuid = _normalizeParamParser(PARAM_PARSER__uuid)'
    )
    expect(result).toContain(
      'const _normalized_PARAM_PARSER__slug = _normalizeParamParser(PARAM_PARSER__slug)'
    )
  })

  it('handles camelCase names from kebab-case filenames', () => {
    const paramParsers: ParamParsersMap = new Map([
      [
        'user-id',
        {
          name: 'userId',
          typeName: 'Param_userId',
          relativePath: 'parsers/user-id',
          absolutePath: '/path/to/parsers/user-id',
        },
      ],
    ])
    const importsMap = new ImportsMap()
    const result = generateNormalizedParamParsersDeclarations(
      paramParsers,
      importsMap
    )
    expect(result).toBe(
      'const _normalized_PARAM_PARSER__userId = _normalizeParamParser(PARAM_PARSER__userId)'
    )
    expect(importsMap.toString()).toContain(
      `import { parser as PARAM_PARSER__userId } from '/path/to/parsers/user-id'`
    )
  })
})

// Per-test temp folder via the recommended vitest `test.extend` fixture pattern.
// Each test gets a fresh isolated directory; cleanup runs after `use` resolves.
const parsersTest = test.extend<{ parsersDir: string }>({
  parsersDir: async ({}, use) => {
    const dir = mkdtempSync(join(tmpdir(), 'vue-router-param-parsers-'))
    writeFileSync(join(dir, 'uuid.ts'), 'export const parser = {}')
    writeFileSync(join(dir, 'slug.ts'), 'export const parser = {}')
    writeFileSync(join(dir, 'uuid.test.ts'), 'test code')
    writeFileSync(join(dir, 'slug.spec.ts'), 'test code')
    writeFileSync(join(dir, 'legacy.js'), 'module.exports = {}')
    writeFileSync(join(dir, 'legacy.test.js'), 'module.exports = {}')
    writeFileSync(join(dir, 'README.md'), '# parsers')
    mkdirSync(join(dir, 'nested'))
    writeFileSync(join(dir, 'nested', 'deep.ts'), 'export const parser = {}')
    await use(dir)
    rmSync(dir, { recursive: true, force: true })
  },
})

describe('scanParamParserFiles', () => {
  parsersTest(
    'picks parsers and ignores tests/specs/nested by default',
    async ({ parsersDir }) => {
      const files = await scanParamParserFiles(
        parsersDir,
        DEFAULT_PARAM_PARSERS_OPTIONS.include,
        DEFAULT_PARAM_PARSERS_OPTIONS.exclude
      )
      expect(files.sort()).toEqual(['slug.ts', 'uuid.ts'])
    }
  )

  parsersTest(
    'respects a custom include that adds js',
    async ({ parsersDir }) => {
      const files = await scanParamParserFiles(
        parsersDir,
        ['*.{ts,js}'],
        DEFAULT_PARAM_PARSERS_OPTIONS.exclude
      )
      expect(files.sort()).toEqual(['legacy.js', 'slug.ts', 'uuid.ts'])
    }
  )

  parsersTest('respects a custom exclude', async ({ parsersDir }) => {
    const files = await scanParamParserFiles(parsersDir, ['*.ts'], ['uuid*'])
    expect(files.sort()).toEqual(['slug.spec.ts', 'slug.ts'])
  })

  parsersTest(
    'returns no files when include is empty',
    async ({ parsersDir }) => {
      const files = await scanParamParserFiles(parsersDir, [], [])
      expect(files).toEqual([])
    }
  )

  parsersTest(
    'never picks nested files even without exclude',
    async ({ parsersDir }) => {
      const files = await scanParamParserFiles(parsersDir, ['*.ts'], [])
      expect(files.some(f => f.includes('nested'))).toBe(false)
    }
  )
})

describe('isRawParamParserSource', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => {
    warnSpy.mockRestore()
  })

  it('returns true when parser is defined via defineParamParserRaw', () => {
    const source = `
      import { defineParamParserRaw } from 'vue-router/experimental'
      export const parser = defineParamParserRaw({
        get: v => v,
        set: v => v,
      })
    `
    expect(isRawParamParserSource(source)).toBe(true)
  })

  it('returns false when parser is defined via defineParamParser', () => {
    const source = `
      import { defineParamParser } from 'vue-router/experimental'
      export const parser = defineParamParser({
        get: v => v,
        set: v => String(v),
      })
    `
    expect(isRawParamParserSource(source)).toBe(false)
  })

  it('supports aliased imports of defineParamParserRaw', () => {
    const source = `
      import { defineParamParserRaw as defineRaw } from 'vue-router/experimental'
      export const parser = defineRaw({
        get: v => v,
        set: v => v,
      })
    `
    expect(isRawParamParserSource(source)).toBe(true)
  })

  it('returns false when the parser export uses a different identifier', () => {
    const source = `
      import { defineParamParserRaw, defineParamParser } from 'vue-router/experimental'
      export const parser = defineParamParser({
        get: v => v,
        set: v => String(v),
      })
      export const other = defineParamParserRaw({
        get: v => v,
        set: v => v,
      })
    `
    expect(isRawParamParserSource(source)).toBe(false)
  })

  it('returns false when defineParamParserRaw is not imported', () => {
    const source = `
      export const parser = {
        get: v => v,
        set: v => v,
      }
    `
    expect(isRawParamParserSource(source)).toBe(false)
  })

  it('returns false for unparseable source', () => {
    expect(isRawParamParserSource('this is not { valid ts')).toBe(false)
  })

  it('detects raw parser when declared under another name and re-exported as parser', () => {
    const source = `
      import { defineParamParserRaw } from 'vue-router/experimental'
      const myParser = defineParamParserRaw({
        get: v => v,
        set: v => v,
      })
      export { myParser as parser }
    `
    expect(isRawParamParserSource(source)).toBe(true)
  })

  it('returns false when defineParamParserRaw comes from another module', () => {
    const source = `
      import { defineParamParserRaw } from 'some-other-package'
      export const parser = defineParamParserRaw({
        get: v => v,
        set: v => v,
      })
    `
    expect(isRawParamParserSource(source)).toBe(false)
  })

  it('warns when parser is re-exported from another module (direct name)', () => {
    const source = `
      import { defineParamParserRaw } from 'vue-router/experimental'
      export { parser } from './other-parser'
    `
    expect(isRawParamParserSource(source, 'my-parser.ts')).toBe(false)
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        'Cannot statically determine if "parser" is raw in "my-parser.ts"'
      )
    )
  })

  it('warns when parser is re-exported from another module (aliased)', () => {
    const source = `
      import { defineParamParserRaw } from 'vue-router/experimental'
      export { something as parser } from './other-parser'
    `
    expect(isRawParamParserSource(source, 'my-parser.ts')).toBe(false)
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        'Cannot statically determine if "parser" is raw in "my-parser.ts"'
      )
    )
  })

  it('does not warn for re-exports that are not the parser export', () => {
    const source = `
      import { defineParamParserRaw } from 'vue-router/experimental'
      export { somethingElse } from './other'
      export const parser = defineParamParserRaw({
        get: v => v,
        set: v => v,
      })
    `
    expect(isRawParamParserSource(source, 'my-parser.ts')).toBe(true)
    expect(warnSpy).not.toHaveBeenCalled()
  })
})

describe('hash param parsers', () => {
  it('discovers hash-only parsers and generates their result types', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    const node = tree.insert('page', 'page.vue')
    node.setCustomRouteBlock('page.vue', {
      params: { hash: { section: 'section' } },
    })
    const parsers: ParamParsersMap = new Map([
      [
        'section',
        {
          name: 'section',
          typeName: 'Param_section',
          relativePath: 'parsers/section.ts',
          absolutePath: '/parsers/section.ts',
        },
      ],
    ])
    expect(collectUsedParamParserNames(tree)).toEqual(new Set(['section']))
    expect(generateParamsTypes(node.params, parsers)).toEqual(['Param_section'])
    expect(collectMissingParamParsers(tree, parsers)).toEqual([])
    expect(collectMissingParamParsers(tree, new Map())).toEqual([
      { parser: 'section', routePath: '/page', filePaths: ['page.vue'] },
    ])
    expect(
      generateParamParserOptions(node.hashParams[0]!, new ImportsMap(), parsers)
    ).toBe('_normalized_PARAM_PARSER__section')
  })
})
