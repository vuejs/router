import type { SFCBlock } from '@vue/compiler-sfc'
import { parse as parseSFC } from '@vue/compiler-sfc'
import type { ResolvedOptions } from '../options'
import { parseJSON5 } from 'confbox/json5'
import { parseYAML } from 'confbox/yaml'
import { diagnostics } from '../diagnostics'
import type { DefinePageQueryParamOptions } from '../../experimental/runtime'
import type { RouteRecordRaw } from '../../types'

export function getRouteBlock(
  path: string,
  content: string,
  options: ResolvedOptions
) {
  if (!content.includes('<route')) return
  const parsedSFC = parseSFC(content, { pad: 'space' }).descriptor
  const blockStr = parsedSFC?.customBlocks.find(b => b.type === 'route')

  if (blockStr) return parseCustomBlock(blockStr, path, options)
}

export interface CustomRouteBlock extends Partial<
  Omit<
    RouteRecordRaw,
    'components' | 'component' | 'children' | 'beforeEnter' | 'name' | 'alias'
  >
> {
  name?: string | undefined | false

  alias?: string[]

  params?: {
    /**
     * Override the parser for a given path param. Set to `null` to remove a
     * filename-based parser (e.g. revert `[id=int]` back to no parser). The
     * options object also allows a custom regexp source with `re`.
     */
    path?: Record<string, string | null | CustomRouteBlockPathParamOptions>

    /**
     * Declare one parser that receives the hash content without the leading `#`.
     */
    hash?: Record<string, string | CustomRouteBlockHashParamOptions>

    /**
     * Declare query params for the route. The value is either a parser name
     * or an options object with `parser`, `format`, `default`, and `required`.
     * The `$parsers` key lists query parsers that read the whole query.
     */
    query?: CustomRouteBlockQueryParams
  }
}

/**
 * Key of `params.query` that lists query parsers.
 */
export const QUERY_PARSERS_KEY = '$parsers'

/**
 * Query params of a {@link CustomRouteBlock}. The `$parsers` key holds the
 * names of query parsers, in order.
 */
export type CustomRouteBlockQueryParams<
  TOptions = CustomRouteBlockQueryParamOptions,
> = {
  $parsers?: string[]
} & Record<string, string | string[] | TOptions>

export interface CustomRouteBlockPathParamOptions {
  parser?: string | null
  /**
   * Source of the regexp used to match the param. `null` uses the default one.
   */
  re?: string | null
}

export interface CustomRouteBlockQueryParamOptions {
  parser?: string
  format?: DefinePageQueryParamOptions['format']
  // TODO: queryKey?: string
  default?: string
  required?: boolean
}

export type CustomRouteBlockHashParamOptions = Omit<
  CustomRouteBlockQueryParamOptions,
  'format'
>

function parseCustomBlock(
  block: SFCBlock,
  filePath: string,
  options: ResolvedOptions
): CustomRouteBlock | void {
  const lang = block.lang ?? options.routeBlockLang

  if (lang === 'json5') {
    try {
      return parseJSON5(block.content)
    } catch (err: any) {
      diagnostics.VUE_ROUTER_B0012({
        type: block.type,
        filePath,
        message: err.message,
      })
    }
  } else if (lang === 'json') {
    try {
      return JSON.parse(block.content)
    } catch (err: any) {
      diagnostics.VUE_ROUTER_B0013({
        type: block.type,
        filePath,
        message: err.message,
      })
    }
  } else if (lang === 'yaml' || lang === 'yml') {
    try {
      return parseYAML(block.content)
    } catch (err: any) {
      diagnostics.VUE_ROUTER_B0014({
        type: block.type,
        filePath,
        message: err.message,
      })
    }
  } else {
    diagnostics.VUE_ROUTER_B0015({ lang, type: block.type, filePath })
  }
}
