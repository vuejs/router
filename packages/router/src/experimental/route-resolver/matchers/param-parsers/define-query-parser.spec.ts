import { describe, expect, it } from 'vitest'
import { mockWarn } from '../../../../../__tests__/vitest-mock-warn'
import { z } from 'zod'
import { createFixedResolver } from '../../resolver-fixed'
import { MatcherPatternPathStatic } from '../matcher-pattern'
import { miss } from '../errors'
import { defineQueryParser, type QueryParser } from './define-query-parser'

function createResolver(parser: QueryParser<any, any>) {
  return createFixedResolver([
    {
      name: 'search',
      path: new MatcherPatternPathStatic('/search'),
      query: [parser],
      parent: null,
    },
  ])
}

describe('defineQueryParser', () => {
  mockWarn()

  it('removes the keys that set returns as nullish and keeps the others', () => {
    const resolver = createResolver(
      defineQueryParser({
        get: query => ({ q: query.q?.[0] ?? '', tags: query.tag ?? [] }),
        set: ({ q, tags }: { q?: string; tags?: string[] }) => ({
          q: q || undefined,
          tag: tags,
        }),
      })
    )
    const current = resolver.resolve('/search?q=vue&tag=a&other=1')

    expect(
      resolver.resolve({ params: { q: '', tags: [] } }, current)
    ).toMatchObject({
      fullPath: '/search?other=1',
      params: { q: '', tags: [] },
    })
  })

  it.each([
    ['calls miss()', () => miss()],
    ['returns null', () => null],
  ])('does not match when get %s', (_, fail) => {
    const resolver = createResolver(
      defineQueryParser({
        get: query => (query.token ? { token: query.token[0]! } : fail()),
        set: ({ token }: { token: string }) => ({ token }),
      })
    )

    expect(resolver.resolve('/search?token=abc').params).toEqual({
      token: 'abc',
    })
    expect(resolver.resolve('/search').matched).toEqual([])
  })

  describe('with a Standard Schema', () => {
    const resolver = createResolver(
      defineQueryParser({
        get: z.object({
          tags: z.array(z.string()).default([]),
          sort: z
            .tuple([z.enum(['asc', 'desc'])])
            .transform(([sort]) => sort)
            .default('asc'),
        }),
        set: ({ tags, sort }: { tags?: string[]; sort?: 'asc' | 'desc' }) => ({
          tags,
          sort,
        }),
      })
    )

    it('reads the query with the schema', () => {
      expect(resolver.resolve('/search?tags=a&sort=desc').params).toEqual({
        tags: ['a'],
        sort: 'desc',
      })
      expect(resolver.resolve('/search').params).toEqual({
        tags: [],
        sort: 'asc',
      })
    })

    it('does not match an invalid query', () => {
      expect(resolver.resolve('/search?sort=up').matched).toEqual([])
    })

    it('keeps matching an invalid query with catch()', () => {
      const resolver = createResolver(
        defineQueryParser({
          get: z.object({
            sort: z
              .tuple([z.enum(['asc', 'desc'])])
              .transform(([sort]) => sort)
              .catch('asc'),
          }),
          set: ({ sort }: { sort?: 'asc' | 'desc' }) => ({ sort }),
        })
      )

      expect(resolver.resolve('/search?sort=up').params).toEqual({
        sort: 'asc',
      })
    })

    it('does not match with an async schema', () => {
      const resolver = createResolver(
        defineQueryParser({
          get: z.object({}).refine(async () => true),
          set: () => ({}),
        })
      )

      expect(resolver.resolve('/search').matched).toEqual([])
      expect('VUE_ROUTER_R0126').toHaveBeenWarned()
    })
  })
})
