import {
  MagicString,
  extractIdentifiers,
  parse as parseSFC,
  walk,
  walkIdentifiers,
} from '@vue/compiler-sfc'
import type { Thenable, TransformResult } from 'unplugin'
import type {
  CallExpression,
  Node,
  ObjectExpression,
  ObjectProperty,
  Program,
  Statement,
} from '@babel/types'
import { diagnostics } from '../diagnostics'
import { toStringLiteral } from '../utils'
import {
  extractStaticImports,
  getLang,
  isCallOf,
  parseCode,
  type StaticImport,
} from './ast'
import type {
  CustomRouteBlock,
  CustomRouteBlockPathParamOptions,
  CustomRouteBlockQueryParamOptions,
} from './customBlock'

const MACRO_DEFINE_PAGE = 'definePage'
export const MACRO_DEFINE_PAGE_QUERY = /[?&]definePage\b/

/**
 * `definePage()` properties read at build time by {@link extractDefinePageInfo}.
 */
const STATIC_PROPERTIES = new Set(['name', 'path', 'alias', 'params'])

/**
 * Whether a `definePage()` property is read by {@link extractDefinePageInfo}.
 * A literal `props: true` or `props: false` is static, other `props` values
 * only exist at runtime. `meta` is static if all its values are.
 */
function isStaticProperty(
  prop: ObjectExpression['properties'][number]
): prop is ObjectProperty {
  const key = getStaticKey(prop)
  return (
    prop.type === 'ObjectProperty' &&
    key !== undefined &&
    (STATIC_PROPERTIES.has(key) ||
      (key === 'props' &&
        (prop as ObjectProperty).value.type === 'BooleanLiteral') ||
      (key === 'meta' && !extractStaticMeta(prop as ObjectProperty).runtime))
  )
}

const NOT_STATIC = Symbol()

/**
 * Whether a top-level `definePage()` property cannot be read at build time: a
 * spread or a computed key that is not a string literal. Such a property has
 * an unknown key, so it is ignored with `VUE_ROUTER_B0040`.
 */
function isUnsupportedProperty(
  prop: ObjectExpression['properties'][number]
): boolean {
  return getStaticKey(prop) === undefined
}

/**
 * Removes TypeScript-only wrappers that do not change the runtime value, such as
 * `'home' satisfies PageName` or `'/home' as const`.
 */
function unwrapStaticExpression(node: Node): Node {
  while (
    node.type === 'TSAsExpression' ||
    node.type === 'TSSatisfiesExpression' ||
    node.type === 'TSNonNullExpression' ||
    node.type === 'ParenthesizedExpression'
  ) {
    node = node.expression
  }
  return node
}

/**
 * Evaluates a JSON-like literal: strings, numbers, booleans, `null`, and
 * arrays and objects of them.
 */
function getStaticValue(node: Node): unknown {
  switch (node.type) {
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
      return node.value
    case 'NullLiteral':
      return null
    case 'TemplateLiteral':
      return node.expressions.length ? NOT_STATIC : node.quasis[0]!.value.cooked
    case 'UnaryExpression':
      return node.operator === '-' && node.argument.type === 'NumericLiteral'
        ? -node.argument.value
        : NOT_STATIC
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
      return getStaticValue(node.expression)
    case 'ArrayExpression': {
      const values = node.elements.map(el =>
        el && el.type !== 'SpreadElement' ? getStaticValue(el) : NOT_STATIC
      )
      return values.includes(NOT_STATIC) ? NOT_STATIC : values
    }
    case 'ObjectExpression': {
      const { value, runtime } = extractStaticEntries(node)
      return runtime ? NOT_STATIC : value
    }
  }
  return NOT_STATIC
}

/**
 * Splits an object literal into its static entries and the keys of the
 * entries that only exist at runtime. With a spread, nothing is static
 * because it could override any entry.
 */
function extractStaticEntries(obj: ObjectExpression) {
  const value: Record<string, unknown> = {}
  const staticProps: Node[] = []
  const runtimeKeys: string[] = []
  let runtime = false
  if (obj.properties.some(prop => prop.type === 'SpreadElement')) {
    return { value, staticProps, runtimeKeys, runtime: true }
  }
  for (const prop of obj.properties) {
    const key = getStaticKey(prop)
    // `__proto__` would set the prototype
    const propValue =
      prop.type !== 'ObjectProperty' || key === undefined || key === '__proto__'
        ? NOT_STATIC
        : getStaticValue(prop.value)
    if (propValue === NOT_STATIC) {
      runtime = true
      if (key !== undefined) runtimeKeys.push(key)
    } else {
      value[key!] = propValue
      staticProps.push(prop)
    }
  }
  return { value, staticProps, runtimeKeys, runtime }
}

/**
 * Static entries of the `meta` property of `definePage()`.
 */
function extractStaticMeta(prop: ObjectProperty) {
  return prop.value.type === 'ObjectExpression'
    ? extractStaticEntries(prop.value)
    : { value: {}, staticProps: [], runtimeKeys: [], runtime: true }
}

/**
 * Generate the ast from a code string and an id. Works with SFC and non-SFC files.
 */
function getCodeAst(code: string, id: string) {
  let offset = 0
  let ast: Program | undefined
  let extraScriptAst: Program | undefined
  const lang = getLang(id.split(MACRO_DEFINE_PAGE_QUERY)[0]!)
  if (lang === 'vue') {
    const { descriptor } = parseSFC(code, { filename: id })
    if (descriptor.scriptSetup) {
      ast = parseCode(
        descriptor.scriptSetup.content,
        descriptor.scriptSetup.lang
      )
      offset = descriptor.scriptSetup.loc.start.offset
      if (descriptor.script) {
        extraScriptAst = parseCode(
          descriptor.script.content,
          descriptor.script.lang
        )
      }
    } else if (descriptor.script) {
      ast = parseCode(descriptor.script.content, descriptor.script.lang)
      offset = descriptor.script.loc.start.offset
    }
  } else if (/[jt]sx?$/.test(lang)) {
    ast = parseCode(code, lang)
  }

  const definePageNodes: CallExpression[] = []
  for (const node of ast?.body || []) {
    const definePageCallNode =
      node.type === 'ExpressionStatement' ? node.expression : node
    if (isCallOf(definePageCallNode, MACRO_DEFINE_PAGE)) {
      definePageNodes.push(definePageCallNode)
    }
  }

  return { ast, extraScriptAst, offset, definePageNodes }
}

/**
 * Extract the source text of an ast node from the original code. Works with
 * SFC and non-SFC files by applying the script block offset.
 *
 * @param source - full source code the ast was parsed from
 * @param node - ast node with source range information
 * @param offset - offset of the parsed script within the source
 * @returns the source text of the node or `undefined` if the node has no range
 */
function getNodeSource(
  source: string,
  node: Node,
  offset: number
): string | undefined {
  if (node.start == null || node.end == null) {
    return undefined
  }
  return source.slice(offset + node.start, offset + node.end)
}

/**
 * Transforms a page file: removes `definePage()` from the component, or keeps
 * only its runtime properties for `?definePage` imports.
 */
export function definePageTransform({
  code,
  id,
  routeProps,
  metaReplaced = false,
  sourcemap = true,
}: {
  code: string
  id: string
  /**
   * Whether `meta` was replaced at build time, e.g. with `route.meta = {}` in
   * `extendRoute()`. Partial edits are merged after the runtime `definePage()`
   * data, so only a replacement requires removing the runtime `meta`. Only
   * used with `?definePage`.
   */
  metaReplaced?: boolean
  /**
   * Names of the params passed as props to the page component. Only used
   * without `?definePage`.
   */
  routeProps?: string[]
  /**
   * Whether to generate a sourcemap for the transform. Only needed in dev or
   * in builds that emit sourcemaps.
   */
  sourcemap?: boolean
}): Thenable<TransformResult> {
  if (!MACRO_DEFINE_PAGE_QUERY.test(id)) {
    return stripDefinePage(code, id, sourcemap, routeProps)
  }

  if (!code.includes(MACRO_DEFINE_PAGE)) {
    // avoid having an invalid module that is just empty
    // https://github.com/posva/unplugin-vue-router/issues/338
    return 'export default {}'
  }

  let ast: Program | undefined
  let extraScriptAst: Program | undefined
  let offset: number
  let definePageNodes: CallExpression[]

  try {
    const result = getCodeAst(code, id)
    ast = result.ast
    extraScriptAst = result.extraScriptAst
    offset = result.offset
    definePageNodes = result.definePageNodes
  } catch (error) {
    // Handle any syntax errors or parsing errors gracefully
    diagnostics.VUE_ROUTER_B0001({
      filename: id,
      message: error instanceof Error ? error.message : 'Unknown error',
    })
    return 'export default {}'
  }

  if (!ast) return

  if (!definePageNodes.length) {
    // e.g. index.vue?definePage that contains a commented `definePage()`
    return 'export default {}'
  } else if (definePageNodes.length > 1) {
    // ignore the extra calls and keep only the first one instead of crashing
    diagnostics.VUE_ROUTER_B0020({ filename: id })
  }

  const definePageNode = definePageNodes[0]!

  // we only want the page info
  const s = new MagicString(code)
  // remove everything except the page info

  const routeRecord = definePageNode.arguments[0]

  if (!routeRecord) {
    throw new SyntaxError(
      `In file "${id}": definePage() expects an object expression as its only argument`
    )
  }

  const scriptBindings = ast.body ? getIdentifiers(ast.body) : new Set<string>()

  // this will throw if a property from the script setup is used in definePage
  try {
    checkInvalidScopeReference(routeRecord, MACRO_DEFINE_PAGE, scriptBindings)
  } catch (error) {
    diagnostics.VUE_ROUTER_B0002({
      filename: id,
      message:
        error instanceof Error
          ? error.message
          : 'Invalid scope reference in definePage',
    })
    return 'export default {}'
  }

  s.remove(offset + routeRecord.end!, code.length)
  s.remove(0, offset + routeRecord.start!)
  s.prepend(`export default `)

  // extracted at build time (or invalid), so only dead weight in the bundle
  const strippedProps = new Set<Node>()
  function removeProperties(obj: ObjectExpression, toRemove: Set<Node>) {
    const props = obj.properties
    props.forEach((prop, i) => {
      if (toRemove.has(prop)) {
        strippedProps.add(prop)
        // up to the next property or `}` to also remove the comma
        s.remove(
          offset + prop.start!,
          offset + (props[i + 1]?.start ?? obj.end! - 1)
        )
      }
    })
  }
  if (routeRecord.type === 'ObjectExpression') {
    removeProperties(
      routeRecord,
      new Set(
        routeRecord.properties.filter(prop => {
          const key = getStaticKey(prop)
          // unsupported properties are ignored at build time, so they must
          // not apply at runtime either
          return (
            isStaticProperty(prop) ||
            isUnsupportedProperty(prop) ||
            (key === 'meta' && metaReplaced)
          )
        })
      )
    )
    const meta = routeRecord.properties.find(
      prop => !strippedProps.has(prop) && getStaticKey(prop) === 'meta'
    )
    if (
      meta?.type === 'ObjectProperty' &&
      meta.value.type === 'ObjectExpression'
    ) {
      const { staticProps } = extractStaticMeta(meta)
      // a replaced `meta` is already removed
      removeProperties(
        meta.value,
        new Set(
          meta.value.properties.filter(prop => staticProps.includes(prop))
        )
      )
    }
  }

  const staticImports = [
    ...(extraScriptAst ? extractStaticImports(extraScriptAst) : []),
    ...extractStaticImports(ast),
  ]

  const usedIds = collectUsedIdentifiers(routeRecord, strippedProps)

  for (const imp of staticImports) {
    const importCode = generateFilteredImportStatement(imp, usedIds)
    if (importCode) {
      s.prepend(importCode + '\n')
    }
  }

  return toTransformResult(s, id, sourcemap)
}

/**
 * Options of {@link transformPageComponent}.
 */
export interface TransformPageComponentOptions {
  /**
   * Names of the params passed as props to the page component, e.g. from
   * `tree.getPropParamNames(filename)`. They are declared in `defineProps()`
   * so Vue passes them as props instead of attrs. Applies even if the file
   * has no `definePage()` call, e.g. with `props` in a `<route>` block.
   */
  routeProps?: string[]

  /**
   * Whether to generate a sourcemap. Only needed in dev or in builds that
   * emit sourcemaps.
   *
   * @default true
   */
  sourcemap?: boolean
}

/**
 * Transforms the code of a page file before Vue compiles it, e.g. in the
 * `transform` hook of a Vite plugin with `enforce: 'pre'`: removes the
 * `definePage()` calls and declares `routeProps` in `defineProps()`. Does not
 * read the file system.
 *
 * @param code - source of the page file: an SFC or a JS/TS file
 * @param filename - path of the file, its extension gives the language
 * @param options - see {@link TransformPageComponentOptions}
 * @returns the transformed code and its sourcemap, or `undefined` if there
 * is nothing to change or if the file cannot be parsed. A parse failure warns
 * with `VUE_ROUTER_B0001` and leaves the code unchanged, so `undefined` does
 * not mean that the call was removed
 */
export function transformPageComponent(
  code: string,
  filename: string,
  { routeProps, sourcemap = true }: TransformPageComponentOptions = {}
): TransformPageComponentResult | undefined {
  return stripDefinePage(code, filename, sourcemap, routeProps)
}

/**
 * Sourcemap returned by {@link transformPageComponent}.
 */
export interface TransformSourceMap {
  version: number
  file: string
  sources: string[]
  sourcesContent?: string[]
  names: string[]
  mappings: string
  toString(): string
  toUrl(): string
}

/**
 * Result of {@link transformPageComponent}.
 */
export interface TransformPageComponentResult {
  code: string
  /**
   * Sourcemap of the transform. `null` with `sourcemap: false`.
   */
  map: TransformSourceMap | null
}

function stripDefinePage(
  code: string,
  id: string,
  sourcemap: boolean,
  routeProps: string[] = []
): TransformPageComponentResult | undefined {
  if (!routeProps.length && !code.includes(MACRO_DEFINE_PAGE)) return

  let result: ReturnType<typeof getCodeAst>
  try {
    result = getCodeAst(code, id)
  } catch (error) {
    diagnostics.VUE_ROUTER_B0001({
      filename: id,
      message: error instanceof Error ? error.message : 'Unknown error',
    })
    return
  }
  const { ast, offset, definePageNodes } = result
  // e.g. a commented `definePage()`
  if (!ast || (!routeProps.length && !definePageNodes.length)) return
  if (definePageNodes.length > 1) {
    diagnostics.VUE_ROUTER_B0020({ filename: id })
  }

  const s = new MagicString(code)

  // remove every definePage() call so duplicates don't leak into the component
  for (const node of definePageNodes) {
    s.remove(offset + node.start!, offset + node.end!)
  }

  if (routeProps.length) {
    declareRouteProps(s, ast, offset, routeProps)
  }

  return s.hasChanged() ? toTransformResult(s, id, sourcemap) : undefined
}

function toTransformResult(
  s: MagicString,
  id: string,
  sourcemap: boolean
): TransformPageComponentResult {
  if (!sourcemap) return { code: s.toString(), map: null }
  return {
    code: s.toString(),
    get map() {
      return s.generateMap({
        source: id,
        includeContent: true,
        hires: 'boundary',
      })
    },
  }
}

/**
 * Declares the route params passed as props in `defineProps()` before Vue compiles the SFC. Without this, Vue would pass
 * the params as attrs because the injected types only exist for TypeScript.
 * Runtime declarations like `defineProps(['a'])` are left untouched.
 *
 * @param s - MagicString of the SFC
 * @param ast - ast of the script setup
 * @param offset - offset of the script setup in the SFC
 * @param propNames - names of the params passed as props
 */
function declareRouteProps(
  s: MagicString,
  ast: Program,
  offset: number,
  propNames: string[]
) {
  walk(ast, {
    enter(node: Node) {
      if (!isCallOf(node, 'defineProps') || node.arguments.length) return
      this.skip()

      const typeArg = (
        node.typeParameters ??
        (node as { typeArguments?: typeof node.typeParameters }).typeArguments
      )?.params[0]
      if (typeArg) {
        // `?:` keeps the optionality and runtime types of the props declared
        // by the user. Vue ignores `any` in intersections
        s.prependLeft(
          offset + typeArg.start!,
          `{ ${propNames.map(name => `${JSON.stringify(name)}?: any`).join('; ')} } & (`
        )
        s.appendRight(offset + typeArg.end!, `)`)
      } else {
        // right before the closing parenthesis
        s.appendLeft(offset + node.end! - 1, JSON.stringify(propNames))
      }
    },
  })
}

type DefinePageParamsInfo = NonNullable<CustomRouteBlock['params']>

/**
 * Properties of `definePage()` read by {@link extractDefinePageInfo}. Pass
 * it to `node.setCustomRouteBlock(filePath, info)`.
 */
export interface DefinePageInfo {
  name?: string | false
  path?: string
  alias?: string[]
  /**
   * Params of the page. `default` values are source code.
   */
  params?: CustomRouteBlock['params']
  /**
   * A literal `props: true` or `props: false`. Other values, e.g. a function,
   * only exist at runtime.
   */
  props?: boolean
  /**
   * Entries of `meta` with static values: literals, and arrays and objects of
   * literals.
   */
  meta?: Record<string, unknown>
  /**
   * Keys of `meta` whose values only exist at runtime, e.g. an imported
   * variable or a function.
   */
  runtimeMetaKeys?: string[]
  /**
   * Whether `definePage()` has properties that only exist at runtime, e.g.
   * a `meta` value that is not static or a `props` function.
   * {@link transformPageComponent} removes them too.
   */
  hasRemainingProperties: boolean
}

/**
 * Reads the `name`, `path`, `alias`, `params`, literal `props` and static
 * `meta` entries of the `definePage()` call
 * of a page file without running it. Does not read the file system. Invalid
 * values are ignored with a warning.
 *
 * @param code - source of the page file: an SFC or a JS/TS file
 * @param filename - path of the file, its extension gives the language
 * @returns the info, or `undefined` if the file has no `definePage()` call
 * or cannot be parsed. A parse failure warns with `VUE_ROUTER_B0003`
 * @throws SyntaxError if the argument of `definePage()` is not an object
 * literal
 */
export function extractDefinePageInfo(
  code: string,
  filename: string
): DefinePageInfo | undefined {
  if (!code.includes(MACRO_DEFINE_PAGE)) return

  let ast: Program | undefined
  let offset: number
  let definePageNodes: CallExpression[]

  try {
    const result = getCodeAst(code, filename)
    ast = result.ast
    offset = result.offset
    definePageNodes = result.definePageNodes
  } catch (error) {
    // Handle any syntax errors or parsing errors gracefully
    diagnostics.VUE_ROUTER_B0003({
      filename,
      message: error instanceof Error ? error.message : 'Unknown error',
    })
    return undefined
  }

  if (!ast) return

  if (!definePageNodes.length) {
    return
  } else if (definePageNodes.length > 1) {
    // ignore the extra calls and keep only the first one instead of crashing
    diagnostics.VUE_ROUTER_B0020({ filename })
  }

  const definePageNode = definePageNodes[0]!

  const routeRecord = definePageNode.arguments[0]
  if (!routeRecord) {
    throw new SyntaxError(
      `In file "${filename}": definePage() expects an object expression as its only argument`
    )
  }

  if (routeRecord.type !== 'ObjectExpression') {
    throw new SyntaxError(
      `In file "${filename}": definePage() expects an object expression as its only argument`
    )
  }

  const routeInfo: DefinePageInfo = { hasRemainingProperties: false }

  for (const prop of routeRecord.properties) {
    if (isUnsupportedProperty(prop)) {
      diagnostics.VUE_ROUTER_B0040({ filename })
      continue
    }

    const key = getStaticKey(prop)

    if (prop.type === 'ObjectProperty' && key !== undefined) {
      if (key === 'name') {
        const value = unwrapStaticExpression(prop.value)
        if (
          value.type !== 'StringLiteral' &&
          (value.type !== 'BooleanLiteral' || value.value !== false)
        ) {
          diagnostics.VUE_ROUTER_B0004({ filename })
        } else {
          routeInfo.name = value.value as string | false
        }
      } else if (key === 'path') {
        const value = unwrapStaticExpression(prop.value)
        if (value.type !== 'StringLiteral') {
          diagnostics.VUE_ROUTER_B0005({ filename })
        } else {
          routeInfo.path = value.value
        }
      } else if (key === 'alias') {
        routeInfo.alias = extractRouteAlias(prop.value, filename)
      } else if (key === 'props') {
        const value = unwrapStaticExpression(prop.value)
        if (value.type === 'BooleanLiteral') {
          routeInfo.props = value.value
        } else {
          routeInfo.hasRemainingProperties = true
        }
      } else if (key === 'meta') {
        const { value, runtimeKeys, runtime } = extractStaticMeta(prop)
        if (Object.keys(value).length) routeInfo.meta = value
        if (runtimeKeys.length) routeInfo.runtimeMetaKeys = runtimeKeys
        if (runtime) routeInfo.hasRemainingProperties = true
      } else if (key === 'params') {
        if (prop.value.type === 'ObjectExpression') {
          routeInfo.params = extractParamsInfo(
            prop.value,
            filename,
            code,
            offset
          )
        }
      } else {
        routeInfo.hasRemainingProperties = true
      }
    } else {
      // methods with a static key are kept at runtime
      routeInfo.hasRemainingProperties = true
    }
  }

  return routeInfo
}

/**
 * Returns the key of a `key: value`, `'key': value`, `['key']: value` or
 * `key() {}` property. Spreads and computed keys that are not string literals
 * return `undefined`.
 */
function getStaticKey(
  prop: ObjectExpression['properties'][number]
): string | undefined {
  if (prop.type === 'SpreadElement') return undefined
  if (prop.computed && prop.key.type !== 'StringLiteral') return undefined
  if (prop.key.type === 'Identifier') return prop.key.name
  if (prop.key.type === 'StringLiteral') return prop.key.value
  return undefined
}

function extractParamsInfo(
  paramsObj: ObjectExpression,
  id: string,
  source: string,
  offset: number
): DefinePageParamsInfo {
  const params: DefinePageParamsInfo = {}

  for (const prop of paramsObj.properties) {
    const key = getStaticKey(prop)
    if (prop.type === 'ObjectProperty' && key !== undefined) {
      if (key === 'query' && prop.value.type === 'ObjectExpression') {
        params.query = extractQueryParams(prop.value, id, source, offset)
      } else if (key === 'path' && prop.value.type === 'ObjectExpression') {
        params.path = extractPathParams(prop.value, id)
      } else if (key === 'hash' && prop.value.type === 'ObjectExpression') {
        params.hash = extractHashParams(prop.value, source, offset)
      }
    }
  }

  return params
}

function extractQueryParams(
  queryObj: ObjectExpression,
  _id: string,
  source: string,
  offset: number
): NonNullable<DefinePageInfo['params']>['query'] {
  const queryParams: NonNullable<DefinePageInfo['params']>['query'] = {}

  for (const prop of queryObj.properties) {
    const paramName = getStaticKey(prop)
    if (prop.type === 'ObjectProperty' && paramName !== undefined) {
      const value = unwrapStaticExpression(prop.value)
      // kept on any key: only `$parsers` takes a list
      if (value.type === 'ArrayExpression') {
        queryParams[paramName] = value.elements.flatMap(element => {
          const el = element && unwrapStaticExpression(element)
          return el?.type === 'StringLiteral' ? [el.value] : []
        })
      } else if (value.type === 'StringLiteral') {
        // we normalize short form for convenience
        queryParams[paramName] = {
          parser: value.value,
        }
      } else if (value.type === 'ObjectExpression') {
        const paramInfo = extractParamOptions(
          value,
          paramName,
          source,
          offset,
          true
        )

        queryParams[paramName] = paramInfo
      }
    }
  }

  return queryParams
}

function extractParamOptions(
  optionsObj: ObjectExpression,
  paramName: string,
  source: string,
  offset: number,
  includeFormat: boolean
): CustomRouteBlockQueryParamOptions {
  const paramInfo: CustomRouteBlockQueryParamOptions = {}
  for (const paramProp of optionsObj.properties) {
    const key = getStaticKey(paramProp)
    if (paramProp.type === 'ObjectProperty' && key !== undefined) {
      if (key === 'parser' && paramProp.value.type === 'StringLiteral') {
        paramInfo.parser = paramProp.value.value
      } else if (
        includeFormat &&
        key === 'format' &&
        paramProp.value.type === 'StringLiteral'
      ) {
        paramInfo.format = paramProp.value.value as 'value' | 'array'
      } else if (
        key === 'required' &&
        paramProp.value.type === 'BooleanLiteral'
      ) {
        paramInfo.required = paramProp.value.value
      } else if (key === 'default') {
        if (typeof paramProp.value.extra?.raw === 'string') {
          paramInfo.default = paramProp.value.extra.raw
        } else if (paramProp.value.type === 'NumericLiteral') {
          paramInfo.default = String(paramProp.value.value)
        } else if (paramProp.value.type === 'StringLiteral') {
          paramInfo.default = JSON.stringify(paramProp.value.value)
        } else if (paramProp.value.type === 'BooleanLiteral') {
          paramInfo.default = String(paramProp.value.value)
        } else if (paramProp.value.type === 'NullLiteral') {
          paramInfo.default = 'null'
        } else if (
          paramProp.value.type === 'UnaryExpression' &&
          (paramProp.value.operator === '-' ||
            paramProp.value.operator === '+' ||
            paramProp.value.operator === '!' ||
            paramProp.value.operator === '~') &&
          paramProp.value.argument.type === 'NumericLiteral'
        ) {
          // support negative numeric literals: -1, -1.5
          paramInfo.default = `${paramProp.value.operator}${paramProp.value.argument.value}`
        } else if (paramProp.value.type === 'ArrowFunctionExpression') {
          const expression = getNodeSource(source, paramProp.value, offset)
          if (expression == null) {
            diagnostics.VUE_ROUTER_B0006({
              paramName,
              type: paramProp.value.type,
            })
          } else {
            paramInfo.default = expression
          }
        } else {
          diagnostics.VUE_ROUTER_B0006({
            paramName,
            type: paramProp.value.type,
          })
        }
      }
    }
  }
  return paramInfo
}

function extractHashParams(
  hashObj: ObjectExpression,
  source: string,
  offset: number
): NonNullable<DefinePageInfo['params']>['hash'] {
  const hashParams: NonNullable<DefinePageInfo['params']>['hash'] = {}
  for (const prop of hashObj.properties) {
    if (
      prop.type === 'ObjectProperty' &&
      !prop.computed &&
      (prop.key.type === 'Identifier' || prop.key.type === 'StringLiteral')
    ) {
      const name =
        prop.key.type === 'Identifier' ? prop.key.name : prop.key.value
      if (prop.value.type === 'StringLiteral') {
        hashParams[name] = prop.value.value
      } else if (prop.value.type === 'ObjectExpression') {
        hashParams[name] = extractParamOptions(
          prop.value,
          name,
          source,
          offset,
          false
        )
      }
    }
  }
  return hashParams
}

function extractPathParams(
  pathObj: ObjectExpression,
  _id: string
): NonNullable<DefinePageInfo['params']>['path'] {
  const pathParams: NonNullable<DefinePageInfo['params']>['path'] = {}

  for (const prop of pathObj.properties) {
    const paramName = getStaticKey(prop)
    if (prop.type !== 'ObjectProperty' || paramName === undefined) {
      continue
    }
    if (prop.value.type === 'StringLiteral') {
      // TODO: we should check if the value is a valid parser type
      pathParams[paramName] = prop.value.value
    } else if (prop.value.type === 'ObjectExpression') {
      const options: CustomRouteBlockPathParamOptions = {}
      for (const optionProp of prop.value.properties) {
        const name = getStaticKey(optionProp)
        if (optionProp.type !== 'ObjectProperty' || name === undefined) {
          continue
        }
        const { value } = optionProp
        if (name === 'parser') {
          if (value.type === 'StringLiteral') options.parser = value.value
          else if (value.type === 'NullLiteral') options.parser = null
        } else if (name === 're') {
          if (value.type === 'RegExpLiteral') options.re = value.pattern
          else if (value.type === 'NullLiteral') options.re = null
        }
      }
      pathParams[paramName] = options
    }
  }

  return pathParams
}

export function extractRouteAlias(
  aliasValue: ObjectProperty['value'],
  id: string
): string[] | undefined {
  aliasValue = unwrapStaticExpression(aliasValue) as typeof aliasValue
  if (
    aliasValue.type !== 'StringLiteral' &&
    aliasValue.type !== 'ArrayExpression'
  ) {
    diagnostics.VUE_ROUTER_B0007({ filename: id })
  } else {
    return aliasValue.type === 'StringLiteral'
      ? [aliasValue.value]
      : aliasValue.elements.flatMap((node): string[] => {
          const value =
            node && node.type !== 'SpreadElement'
              ? unwrapStaticExpression(node)
              : node
          if (value?.type === 'StringLiteral') {
            return [value.value]
          }
          diagnostics.VUE_ROUTER_B0008({
            found: value?.type ? `"${value.type}" ` : '',
            filename: id,
          })
          return []
        })
  }
  return undefined
}

function checkInvalidScopeReference(
  node: Node | undefined,
  method: string,
  setupBindings: Set<string>
) {
  if (!node || !setupBindings.size) return
  walkIdentifiers(node, id => {
    if (setupBindings.has(id.name)) {
      throw new SyntaxError(
        `\`${method}()\` in <script setup> cannot reference locally declared variables (${id.name}) because it will be hoisted outside of the setup() function.`
      )
    }
  })
}

/**
 * Collects the names a node references at runtime, ignoring `excluded` nodes.
 */
function collectUsedIdentifiers(root: Node, excluded: Set<Node>): Set<string> {
  const usedIds = new Set<string>()
  const collect = (node: Node) =>
    walkIdentifiers(node, id => {
      // `parentStack` is unreliable after a TypeScript type, so compare ranges
      for (const { start, end } of excluded) {
        if (id.start! >= start! && id.end! <= end!) return
      }
      usedIds.add(id.name)
    })

  collect(root)

  // `walkIdentifiers()` skips JSX tags and the runtime code in these TS nodes
  walk(root, {
    enter(node: Node, parent: Node | null) {
      if (excluded.has(node)) {
        this.skip()
      } else if (node.type === 'JSXIdentifier') {
        if (
          parent?.type === 'JSXOpeningElement' ||
          (parent?.type === 'JSXMemberExpression' && parent.object === node)
        ) {
          usedIds.add(node.name)
        }
      } else if (
        node.type === 'TSParameterProperty' &&
        node.parameter.type === 'AssignmentPattern'
      ) {
        collect(node.parameter.right)
      } else if (node.type === 'TSEnumMember' && node.initializer) {
        collect(node.initializer)
      }
    },
  })

  return usedIds
}

const SCOPE_BOUNDARY_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'ObjectMethod',
  'ClassMethod',
  'ClassPrivateMethod',
  'ClassDeclaration',
  'ClassExpression',
  'StaticBlock',
])

function getIdentifiers(stmts: Statement[]): Set<string> {
  const ids = new Set<string>()
  const addPattern = (node: Node) => {
    for (const id of extractIdentifiers(node)) {
      ids.add(id.name)
    }
  }

  for (const stmt of stmts) {
    const node =
      stmt.type === 'ExportDefaultDeclaration' ||
      (stmt.type === 'ExportNamedDeclaration' && stmt.declaration)
        ? stmt.declaration!
        : stmt
    if (node.type === 'VariableDeclaration') {
      if (node.declare) continue
      for (const decl of node.declarations) addPattern(decl.id)
    } else if (
      node.type === 'FunctionDeclaration' ||
      node.type === 'ClassDeclaration'
    ) {
      if (node.declare || !node.id) continue
      ids.add(node.id.name)
    } else if (node.type === 'TSEnumDeclaration') {
      if (node.declare) continue
      ids.add(node.id.name)
    } else if (
      node.type === 'TSModuleDeclaration' &&
      !node.declare &&
      node.id.type === 'Identifier'
    ) {
      ids.add(node.id.name)
    } else {
      walk(node, {
        enter(child: Node) {
          if (SCOPE_BOUNDARY_TYPES.has(child.type)) {
            this.skip()
            return
          }
          if (
            child.type === 'VariableDeclaration' &&
            child.kind === 'var' &&
            !child.declare
          ) {
            for (const decl of child.declarations) addPattern(decl.id)
          }
        },
      })
    }
  }
  return ids
}

function generateFilteredImportStatement(
  parsedImports: StaticImport,
  usedIds: Set<string>
) {
  if (usedIds.size < 1) return null

  const { namedImports, defaultImport, namespacedImport } = parsedImports
  const specifier = toStringLiteral(parsedImports.specifier)

  if (namespacedImport && usedIds.has(namespacedImport)) {
    const defaultBinding =
      defaultImport && usedIds.has(defaultImport) ? `${defaultImport}, ` : ''
    return `import ${defaultBinding}* as ${namespacedImport} from ${specifier}`
  }

  let importListCode = ''
  if (defaultImport && usedIds.has(defaultImport)) {
    importListCode += defaultImport
  }

  let namedImportListCode = ''
  for (const { imported, local, isStringLiteral } of namedImports) {
    if (usedIds.has(local)) {
      namedImportListCode += namedImportListCode ? `, ` : ''
      namedImportListCode += isStringLiteral
        ? `${JSON.stringify(imported)} as ${local}`
        : imported === local
          ? imported
          : `${imported} as ${local}`
    }
  }

  importListCode += importListCode && namedImportListCode ? ', ' : ''
  importListCode += namedImportListCode ? `{${namedImportListCode}}` : ''

  if (!importListCode) return null

  return `import ${importListCode} from ${specifier}`
}
