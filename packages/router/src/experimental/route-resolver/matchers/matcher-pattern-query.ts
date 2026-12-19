import { toValue } from 'vue'
import type {
  MatcherParamsFormatted,
  MatcherPattern,
  MatcherQueryParams,
} from './matcher-pattern'
import type { ParamParser } from './param-parsers'
import { identityFn, isArray } from '../../../utils'

/**
 * Handles the `query` part of a URL. It can transform a query object into an
 * object of params and vice versa.
 */
export interface MatcherPatternQuery<
  TParams extends MatcherParamsFormatted = MatcherParamsFormatted,
  TParamsRaw extends MatcherParamsFormatted = TParams,
> extends MatcherPattern<MatcherQueryParams, TParams, TParamsRaw> {}

/**
 * Matcher for a specific query parameter. It will read and write the parameter
 */
export class MatcherPatternQueryParam<
  T,
  ParamName extends string,
> implements MatcherPatternQuery<Record<ParamName, T>> {
  constructor(
    private paramName: ParamName,
    private queryKey: string,
    private format: 'value' | 'array',
    private parser: ParamParser<T> = {},
    private defaultValue?: (() => T) | T,
    private required?: boolean
  ) {}

  match(query: MatcherQueryParams): Record<ParamName, T> | null {
    const queryValue = query[this.queryKey]
    const values =
      queryValue == null ? [] : isArray(queryValue) ? queryValue : [queryValue]
    const hasDefault = this.defaultValue !== undefined
    // without a default, an array param is never undefined
    const isArrayWithoutDefault = this.format === 'array' && !hasDefault
    const get = this.parser.get || identityFn

    let value: T | undefined

    // a missing value param skips the parser
    if (values.length || isArrayWithoutDefault) {
      try {
        // value => keep the last value if multiple
        value = get(this.format === 'value' ? values.at(-1) : values) as T
      } catch (error) {
        // only propagate the miss for required params without a default
        if (this.required && !hasDefault) throw error
        // an invalid value is like a missing one
        if (isArrayWithoutDefault) value = get([]) as T
      }
    }

    // a missing value (absent, invalid, or nullish result) uses the default,
    // or misses if required. Optional params keep null/undefined
    if (value == null) {
      if (hasDefault) {
        value = toValue(this.defaultValue)
      } else if (this.required) {
        return null
      }
    }

    return {
      [this.paramName]: value,
      // This is a TS limitation
    } as Record<ParamName, T>
  }

  build(params: Record<ParamName, T>): MatcherQueryParams {
    // a missing param lets `to.query` provide the value
    if (!(this.paramName in params)) return {}

    const paramValue = params[this.paramName]

    return {
      // nullish removes the key from the current query
      [this.queryKey]:
        paramValue == null
          ? undefined
          : ((this.parser.set || identityFn)(
              paramValue
            ) as MatcherQueryParams[string]),
    }
  }
}
