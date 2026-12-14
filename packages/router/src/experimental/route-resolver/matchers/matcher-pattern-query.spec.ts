import { describe, expect, it } from 'vitest'
import { MatcherPatternQueryParam } from './matcher-pattern-query'
import {
  PARAM_PARSER_INT,
  PARAM_PARSER_BOOL,
  defineParamParserRaw,
  type ParamParser,
} from './param-parsers'
import { MatchMiss } from './errors'

describe('MatcherPatternQueryParam', () => {
  describe('match() - format: value', () => {
    it('extracts single string value', () => {
      const matcher = new MatcherPatternQueryParam('userId', 'user_id', 'value')
      expect(matcher.match({ user_id: 'abc123' })).toEqual({ userId: 'abc123' })
    })

    it('takes last value from array', () => {
      const matcher = new MatcherPatternQueryParam('userId', 'user_id', 'value')
      expect(matcher.match({ user_id: ['first', 'second'] })).toEqual({
        userId: 'second',
      })
    })

    it('keeps an empty value', () => {
      const matcher = new MatcherPatternQueryParam('userId', 'user_id', 'value')
      expect(matcher.match({ user_id: [''] })).toEqual({ userId: '' })
    })
  })

  describe('match() - format: array', () => {
    it('extracts array value', () => {
      const matcher = new MatcherPatternQueryParam('tags', 'tag', 'array')
      expect(matcher.match({ tag: ['vue', 'router'] })).toEqual({
        tags: ['vue', 'router'],
      })
    })

    it('converts single value to array', () => {
      const matcher = new MatcherPatternQueryParam('tags', 'tag', 'array')
      expect(matcher.match({ tag: 'vue' })).toEqual({ tags: ['vue'] })
    })

    it('handles null in array format', () => {
      const matcher = new MatcherPatternQueryParam('tags', 'tag', 'array')
      expect(matcher.match({ tag: null })).toEqual({ tags: [] })
    })

    it('handles missing query', () => {
      const matcher = new MatcherPatternQueryParam('tags', 'tag', 'array')
      expect(matcher.match({})).toEqual({ tags: [] })
    })
  })

  describe('build()', () => {
    describe('format: value', () => {
      it('builds query from single value', () => {
        const matcher = new MatcherPatternQueryParam(
          'userId',
          'user_id',
          'value'
        )
        expect(matcher.build({ userId: 'abc123' })).toEqual({
          user_id: 'abc123',
        })
      })

      it('strips off undefined values', () => {
        const matcher = new MatcherPatternQueryParam(
          'userId',
          'user_id',
          'value'
        )
        // @ts-expect-error: not sure if this should be allowed
        expect(matcher.build({})).toEqual({})
        expect(matcher.build({ userId: undefined })).toEqual({})
      })
    })

    describe('format: array', () => {
      it('builds query from array value', () => {
        const matcher = new MatcherPatternQueryParam('tags', 'tag', 'array')
        expect(matcher.build({ tags: ['vue', 'router'] })).toEqual({
          tag: ['vue', 'router'],
        })
      })

      it('builds query from single value as array', () => {
        const matcher = new MatcherPatternQueryParam('tags', 'tag', 'array')
        expect(matcher.build({ tags: ['vue'] })).toEqual({ tag: ['vue'] })
      })
    })
  })

  describe('default values', () => {
    it('uses function default value when query param missing', () => {
      const matcher = new MatcherPatternQueryParam(
        'page',
        'p',
        'value',
        undefined,
        () => '1'
      )
      expect(matcher.match({})).toEqual({ page: '1' })
    })

    it('uses static default value', () => {
      const matcher = new MatcherPatternQueryParam(
        'limit',
        'l',
        'value',
        undefined,
        '10'
      )
      expect(matcher.match({})).toEqual({ limit: '10' })
    })

    it('prefers actual value over default', () => {
      const matcher = new MatcherPatternQueryParam(
        'page',
        'p',
        'value',
        undefined,
        '1'
      )
      expect(matcher.match({ p: '5' })).toEqual({ page: '5' })
    })
  })

  describe('parser integration', () => {
    it('can use custom PARAM_PARSER_INT for numbers', () => {
      const matcher = new MatcherPatternQueryParam(
        'count',
        'c',
        'value',
        PARAM_PARSER_INT
      )
      expect(matcher.match({ c: '42' })).toEqual({ count: 42 })
      expect(matcher.build({ count: 42 })).toEqual({ c: '42' })
    })

    it('swallows parser miss for optional param without default', () => {
      const matcher = new MatcherPatternQueryParam(
        'count',
        'c',
        'value',
        PARAM_PARSER_INT
      )
      // optional query params should not propagate parser misses
      expect(matcher.match({ c: 'invalid' })).toEqual({ count: undefined })
    })

    it('uses an empty array for a parser miss in an optional array param', () => {
      const matcher = new MatcherPatternQueryParam(
        'ids',
        'id',
        'array',
        PARAM_PARSER_INT
      )
      expect(matcher.match({ id: ['1', 'abc'] })).toEqual({ ids: [] })
    })

    it('uses the raw parser empty value for a miss in an optional array param', () => {
      const matcher = new MatcherPatternQueryParam(
        'ids',
        'id',
        'array',
        defineParamParserRaw<Set<string>>({
          get: value => {
            if (value?.includes('bad')) throw new MatchMiss()
            return new Set(value as string[])
          },
          set: value => [...value],
        })
      )
      expect(matcher.match({ id: ['bad'] })).toEqual({ ids: new Set() })
    })

    it('misses if the empty value also misses in an optional array param', () => {
      const matcher = new MatcherPatternQueryParam(
        'ids',
        'id',
        'array',
        defineParamParserRaw<Set<string>>({
          get: () => {
            throw new MatchMiss()
          },
          set: value => [...value],
        })
      )
      expect(() => matcher.match({ id: ['bad'] })).toThrow(MatchMiss)
      expect(() => matcher.match({})).toThrow(MatchMiss)
    })

    it('falls back to default on parser error', () => {
      const matcher = new MatcherPatternQueryParam(
        'count',
        'c',
        'value',
        PARAM_PARSER_INT,
        0
      )
      expect(matcher.match({ c: 'invalid' })).toEqual({ count: 0 })
    })

    it('can use PARAM_PARSER_BOOL for booleans', () => {
      const matcher = new MatcherPatternQueryParam(
        'enabled',
        'e',
        'value',
        PARAM_PARSER_BOOL
      )

      expect(matcher.match({ e: 'true' })).toEqual({ enabled: true })
      expect(matcher.match({ e: 'false' })).toEqual({ enabled: false })
      expect(matcher.build({ enabled: false })).toEqual({ e: 'false' })
      expect(matcher.build({ enabled: true })).toEqual({ e: 'true' })
    })
  })

  describe('missing query parameters', () => {
    it('handles missing query param with default', () => {
      const matcher = new MatcherPatternQueryParam(
        'userId',
        'user_id',
        'value',
        undefined,
        'default'
      )
      expect(matcher.match({})).toEqual({
        userId: 'default',
      })
    })

    it('returns undefined for missing optional param without default', () => {
      const matcher = new MatcherPatternQueryParam('userId', 'user_id', 'value')
      expect(matcher.match({})).toEqual({ userId: undefined })
    })

    it('uses function default when query param missing', () => {
      const matcher = new MatcherPatternQueryParam(
        'timestamp',
        'ts',
        'value',
        PARAM_PARSER_INT,
        () => 0
      )
      expect(matcher.match({})).toEqual({ timestamp: 0 })
    })

    it('uses default when query param missing in array format', () => {
      const matcher = new MatcherPatternQueryParam(
        'items',
        'item',
        'array',
        undefined,
        ['a']
      )
      expect(matcher.match({})).toEqual({ items: ['a'] })
    })
  })

  describe('required parameter', () => {
    it('returns null for required: true when param is missing', () => {
      const matcher = new MatcherPatternQueryParam(
        'requiredParam',
        'req',
        'value',
        undefined,
        undefined,
        true
      )
      expect(matcher.match({})).toBe(null)
    })

    it('uses actual value when required: true and param exists', () => {
      const matcher = new MatcherPatternQueryParam(
        'requiredParam',
        'req',
        'value',
        undefined,
        undefined,
        true
      )
      expect(matcher.match({ req: 'value' })).toEqual({
        requiredParam: 'value',
      })
    })

    it('uses default over required (default takes precedence)', () => {
      const matcher = new MatcherPatternQueryParam(
        'param',
        'p',
        'value',
        undefined,
        'default',
        true
      )
      // Even with required: true, default should be used if param is missing
      expect(matcher.match({})).toEqual({ param: 'default' })
    })

    it('throws MatchMiss for required: true with invalid parser value', () => {
      const matcher = new MatcherPatternQueryParam(
        'count',
        'c',
        'value',
        PARAM_PARSER_INT,
        undefined,
        true
      )
      // Parser throws on invalid value, should propagate
      expect(() => matcher.match({ c: 'invalid' })).toThrow(MatchMiss)
    })

    it('falls back to default on parser error even when required', () => {
      const matcher = new MatcherPatternQueryParam(
        'count',
        'c',
        'value',
        PARAM_PARSER_INT,
        0, // default value
        true // required
      )
      // Invalid value should fallback to default instead of throwing
      expect(matcher.match({ c: 'invalid' })).toEqual({ count: 0 })
    })

    it('returns empty array for missing optional param with array format', () => {
      const matcher = new MatcherPatternQueryParam(
        'items',
        'item',
        'array',
        undefined,
        undefined,
        false
      )
      // Array format with missing param returns [], not undefined
      expect(matcher.match({})).toEqual({ items: [] })
    })

    it('returns empty array for required: true with array format (parsed value is [])', () => {
      const matcher = new MatcherPatternQueryParam(
        'items',
        'item',
        'array',
        undefined,
        undefined,
        true
      )
      // Array format normalizes missing query param to [] *before* the parser runs.
      // Since [] is a valid parsed value (not undefined), required: true doesn't trigger.
      // This is expected behavior - array format treats missing as "empty array".
      expect(matcher.match({})).toEqual({ items: [] })
    })
  })

  describe('empty value (e.g. ?page)', () => {
    const match = (
      format: 'value' | 'array',
      parser: ParamParser<any> | undefined,
      defaultValue?: number,
      required?: boolean
    ) =>
      new MatcherPatternQueryParam<any, 'page'>(
        'page',
        'page',
        format,
        parser,
        defaultValue,
        required
      ).match({ page: [''] })

    it('keeps the empty string without parser', () => {
      expect(match('value', undefined)).toEqual({ page: '' })
    })

    it('handles an invalid empty value', () => {
      expect(match('value', PARAM_PARSER_INT, 1)).toEqual({ page: 1 })
      expect(() => match('value', PARAM_PARSER_INT, undefined, true)).toThrow(
        MatchMiss
      )
      expect(match('value', PARAM_PARSER_INT)).toEqual({ page: undefined })
    })

    it('handles a null result', () => {
      const rawParser = defineParamParserRaw<number | null>({
        get: () => null,
        set: () => null,
      })
      expect(match('array', rawParser, 1)).toEqual({ page: 1 })
      expect(match('array', rawParser, undefined, true)).toBe(null)
      expect(match('array', rawParser)).toEqual({ page: null })
    })

    it('lets the parser give it a meaning', () => {
      const parser = defineParamParserRaw<number>({
        get: value => (value === '' ? 1 : Number(value)),
        set: String,
      })
      expect(match('value', parser, 2)).toEqual({ page: 1 })
    })
  })

  describe('edge cases', () => {
    it('handles empty array', () => {
      const matcher = new MatcherPatternQueryParam('items', 'item', 'array')
      expect(matcher.match({ item: [] })).toEqual({ items: [] })
    })
  })

  it('should work without parser parameter', () => {
    const matcher = new MatcherPatternQueryParam('test', 'test_param', 'value')
    expect(matcher.match({ test_param: 'value' })).toEqual({
      test: 'value',
    })
    expect(matcher.build({ test: 'value' })).toEqual({
      test_param: 'value',
    })
  })

  describe('parser fallback', () => {
    describe('match', () => {
      it('keeps the value when parser.get is undefined', () => {
        const matcher = new MatcherPatternQueryParam(
          'test',
          'test_param',
          'value',
          {},
          'default'
        )
        expect(matcher.match({ test_param: 'value' })).toEqual({
          test: 'value',
        })
        // null is a missing key
        expect(matcher.match({ test_param: null })).toEqual({
          test: 'default',
        })
        expect(matcher.match({})).toEqual({ test: 'default' })
      })

      it('should handle array format with missing get method', () => {
        const matcher = new MatcherPatternQueryParam(
          'test',
          'test_param',
          'array',
          {}
        )
        expect(matcher.match({ test_param: ['a', 'b'] })).toEqual({
          test: ['a', 'b'],
        })
        expect(matcher.match({ test_param: 'single' })).toEqual({
          test: ['single'],
        })
      })
    })

    describe('build', () => {
      it('keeps the value when parser.set is undefined', () => {
        const matcher = new MatcherPatternQueryParam(
          'test',
          'test_param',
          'value',
          {}
        )
        expect(matcher.build({ test: 'value' })).toEqual({
          test_param: 'value',
        })
        expect(matcher.build({ test: undefined })).toEqual({})
      })

      it('should handle array values with missing set method', () => {
        const matcher = new MatcherPatternQueryParam(
          'test',
          'test_param',
          'array',
          {}
        )
        expect(matcher.build({ test: ['a', 'b'] })).toEqual({
          test_param: ['a', 'b'],
        })
      })
    })
  })
})
