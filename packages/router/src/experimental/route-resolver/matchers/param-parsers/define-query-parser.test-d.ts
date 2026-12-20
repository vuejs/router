import { describe, expectTypeOf, it } from 'vitest'
import { z } from 'zod'
import type { RouteRecordInfo } from '../../../../typed-routes'
import type { EXPERIMENTAL_RouteLocationAsNamedTyped } from '../../../route-location'
import { definePage } from '../../../runtime'
import {
  defineQueryParser,
  type QueryParser,
  type ExtractQueryParserParams,
  type ExtractQueryParserParamsRaw,
} from './define-query-parser'

declare module '../../../../config' {
  interface TypesConfig {
    _QueryParsers: {
      search: { parser: QueryParser<{ q: string }> }
    }
  }
}

describe('definePage() $parsers', () => {
  it('accepts query parser names', () => {
    definePage({ params: { query: { $parsers: ['search'], page: 'int' } } })
  })

  it('rejects unknown names', () => {
    definePage({
      params: {
        query: {
          $parsers: [
            // @ts-expect-error: not a query parser
            'int',
          ],
        },
      },
    })
  })

  it('rejects a query parser as a single param parser', () => {
    definePage({
      params: {
        query: {
          // @ts-expect-error: single params take param parsers
          q: 'search',
        },
      },
    })
  })
})

describe('defineQueryParser', () => {
  it('infers the params from get', () => {
    const parser = defineQueryParser({
      get: query => ({ q: query.q?.[0] ?? '', page: Number(query.page?.[0]) }),
      set: params => {
        expectTypeOf(params).toEqualTypeOf<{ q: string; page: number }>()
        return { q: params.q, page: String(params.page) }
      },
    })
    expectTypeOf<ExtractQueryParserParams<typeof parser>>().toEqualTypeOf<{
      q: string
      page: number
    }>()
    expectTypeOf<ExtractQueryParserParamsRaw<typeof parser>>().toEqualTypeOf<{
      q: string
      page: number
    }>()
  })

  it('infers the raw params from set', () => {
    const parser = defineQueryParser({
      get: query => ({ q: query.q?.[0] ?? '' }),
      set: ({ q }: { q?: string | null }) => ({ q }),
    })
    expectTypeOf<ExtractQueryParserParams<typeof parser>>().toEqualTypeOf<{
      q: string
    }>()
    expectTypeOf<ExtractQueryParserParamsRaw<typeof parser>>().toEqualTypeOf<{
      q?: string | null
    }>()
  })

  it('infers the params from a Standard Schema', () => {
    const parser = defineQueryParser({
      get: z.object({ tags: z.array(z.string()).default([]) }),
      set: params => {
        expectTypeOf(params).toEqualTypeOf<{ tags: string[] }>()
        return params
      },
    })
    expectTypeOf<ExtractQueryParserParams<typeof parser>>().toEqualTypeOf<{
      tags: string[]
    }>()
    expectTypeOf<ExtractQueryParserParamsRaw<typeof parser>>().toEqualTypeOf<{
      tags: string[]
    }>()
  })

  it('requires the params inferred from get when navigating', () => {
    const parser = defineQueryParser({
      get: query => ({ q: query.q?.[0] ?? '', tags: query.tag ?? [] }),
      set: ({ q, tags }) => ({ q, tag: tags }),
    })
    // same shape as the generated route map
    type RouteMap = {
      search: RouteRecordInfo<
        'search',
        '/search',
        ExtractQueryParserParamsRaw<typeof parser>,
        ExtractQueryParserParams<typeof parser>
      >
    }
    type Location = EXPERIMENTAL_RouteLocationAsNamedTyped<RouteMap, 'search'>

    const push = (to: Location) => to

    push({ name: 'search', params: { q: 'vue', tags: ['a'] } })
    push({
      name: 'search',
      // @ts-expect-error: missing tags
      params: { q: 'vue' },
    })
    // @ts-expect-error: missing params
    push({ name: 'search' })
  })

  it('requires set with a Standard Schema', () => {
    // @ts-expect-error: a schema cannot write the query back
    defineQueryParser({ get: z.object({ q: z.array(z.string()) }) })
  })

  it('rejects a get that does not return an object', () => {
    defineQueryParser({
      // @ts-expect-error: params must be an object
      get: () => 'q',
      set: () => ({}),
    })
  })
})
