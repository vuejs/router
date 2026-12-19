import { describe, expectTypeOf, it } from 'vitest'
import { z } from 'zod'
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
      // @ts-expect-error: not a query parser
      params: { query: { $parsers: ['int'] } },
    })
  })

  it('rejects a query parser as a single param parser', () => {
    definePage({
      // @ts-expect-error: single params take param parsers
      params: { query: { q: 'search' } },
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
      set: ({ tags }) => ({ tags }),
    })
    expectTypeOf<ExtractQueryParserParams<typeof parser>>().toEqualTypeOf<{
      tags: string[]
    }>()
  })

  it('requires set with a Standard Schema', () => {
    // @ts-expect-error: a schema cannot write the query back
    defineQueryParser({ get: z.object({ q: z.array(z.string()) }) })
  })

  it('rejects a get that does not return an object', () => {
    // @ts-expect-error: params must be an object
    defineQueryParser({ get: () => 'q', set: () => ({}) })
  })
})
