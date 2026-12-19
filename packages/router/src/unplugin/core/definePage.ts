import {
  generateTransform,
  isCallOf,
  parseSFC,
  MagicString,
  checkInvalidScopeReference,
  babelParse,
  getLang,
} from '@vue-macros/common'
import type { Thenable, TransformResult } from 'unplugin'
import type { SourceMap } from 'magic-string'
import type {
  CallExpression,
  Node,
  ObjectExpression,
  ObjectProperty,
  Program,
  Statement,
} from '@babel/types'
import { walkAST } from 'ast-walker-scope'
import { diagnostics } from '../diagnostics'
import type { ParsedStaticImport } from 'mlly'
import { findStaticImports, parseStaticImport } from 'mlly'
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
  const lang = getLang(id.split(MACRO_DEFINE_PAGE_QUERY)[0]!)
  if (lang === 'vue') {
    const sfc = parseSFC(code, id)
    if (sfc.scriptSetup) {
      ast = sfc.getSetupAst()
      offset = sfc.scriptSetup.loc.start.offset
    } else if (sfc.script) {
      ast = sfc.getScriptAst()
      offset = sfc.script.loc.start.offset
    }
  } else if (/[jt]sx?$/.test(lang)) {
    ast = babelParse(code, lang)
  }

  const definePageNodes: CallExpression[] = (ast?.body || [])
    .map(node => {
      const definePageCallNode =
        node.type === 'ExpressionStatement' ? node.expression : node
      return isCallOf(definePageCallNode, MACRO_DEFINE_PAGE)
        ? definePageCallNode
        : null
    })
    .filter(node => !!node)

  return { ast, offset, definePageNodes }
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
  let offset: number
  let definePageNodes: CallExpression[]

  try {
    const result = getCodeAst(code, id)
    ast = result.ast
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

  const scriptBindings = ast.body ? getIdentifiers(ast.body) : []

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

  // find all static imports and filter out the ones that are not used
  const staticImports = findStaticImports(code)

  const usedIds = new Set<string>()
  const localIds = new Set<string>()

  walkAST(routeRecord, {
    enter(node) {
      if (strippedProps.has(node)) {
        this.skip()
        // skip literal keys from object properties
      } else if (
        this.parent?.type === 'ObjectProperty' &&
        this.parent.key === node &&
        // still track computed keys [a + b]: 1
        !this.parent.computed &&
        node.type === 'Identifier'
      ) {
        this.skip()
      } else if (
        // filter out things like 'log' in console.log
        this.parent?.type === 'MemberExpression' &&
        this.parent.property === node &&
        !this.parent.computed &&
        node.type === 'Identifier'
      ) {
        this.skip()
        // types are stripped off so we can skip them
      } else if (node.type === 'TSTypeAnnotation') {
        this.skip()
        // track everything else
      } else if (node.type === 'Identifier' && !localIds.has(node.name)) {
        usedIds.add(node.name)
        // track local ids that could shadow an import
      } else if ('scopeIds' in node && node.scopeIds instanceof Set) {
        // avoid adding them to the usedIds list
        for (const id of node.scopeIds as Set<string>) {
          localIds.add(id)
        }
      }
    },
    leave(node) {
      if ('scopeIds' in node && node.scopeIds instanceof Set) {
        // clear out local ids
        for (const id of node.scopeIds as Set<string>) {
          localIds.delete(id)
        }
      }
    },
  })

  for (const imp of staticImports) {
    const importCode = generateFilteredImportStatement(
      parseStaticImport(imp),
      usedIds
    )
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
 * Result of {@link transformPageComponent}.
 */
export interface TransformPageComponentResult {
  code: string
  /**
   * Sourcemap of the transform. `null` with `sourcemap: false`.
   */
  map: SourceMap | null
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

/**
 * Same as `generateTransform()` but skips the sourcemap when it's not needed
 * (e.g. a build without `build.sourcemap`).
 */
function toTransformResult(
  s: MagicString,
  id: string,
  sourcemap: boolean
): TransformPageComponentResult {
  // `s` always changed: `generateTransform()` returns a result
  return sourcemap
    ? generateTransform(s, id)!
    : { code: s.toString(), map: null }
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
  walkAST(ast, {
    enter(node) {
      if (!isCallOf(node, 'defineProps') || node.arguments.length) return
      this.skip()

      // babel 7 uses `typeParameters`
      const typeArg = (
        node.typeArguments ??
        (node as { typeParameters?: typeof node.typeArguments }).typeParameters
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
          const el =
            element && element.type !== 'SpreadElement'
              ? unwrapStaticExpression(element)
              : element
          return el?.type === 'StringLiteral' ? [el.value] : []
        })
      } else if (prop.value.type === 'StringLiteral') {
        // we normalize short form for convenience
        queryParams[paramName] = {
          parser: prop.value.value,
        }
      } else if (prop.value.type === 'ObjectExpression') {
        const paramInfo = extractParamOptions(
          prop.value,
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

const getIdentifiers = (stmts: Statement[]) => {
  let ids: string[] = []
  walkAST(
    {
      type: 'Program',
      body: stmts,
      directives: [],
      sourceType: 'module',
    },
    {
      enter(node) {
        if (node.type === 'BlockStatement') {
          this.skip()
        }
      },
      leave(node) {
        if (node.type !== 'Program') return
        ids = Object.keys(this.scope)
      },
    }
  )

  return ids
}

/**
 * Generate a filtere import statement based on a set of identifiers that should be kept.
 *
 * @param parsedImports - parsed imports with mlly
 * @param usedIds - set of used identifiers
 * @returns `null` if no import statement should be generated, otherwise the import statement as a string without a newline
 */
function generateFilteredImportStatement(
  parsedImports: ParsedStaticImport,
  usedIds: Set<string>
) {
  if (!parsedImports || usedIds.size < 1) return null

  const { namedImports, defaultImport, namespacedImport } = parsedImports

  if (namespacedImport && usedIds.has(namespacedImport)) {
    return `import * as ${namespacedImport} from '${parsedImports.specifier}'`
  }

  let importListCode = ''
  if (defaultImport && usedIds.has(defaultImport)) {
    importListCode += defaultImport
  }

  let namedImportListCode = ''
  for (const importName in namedImports) {
    const localName = namedImports[importName]
    if (usedIds.has(localName)) {
      // add comma if we have more than one named import
      namedImportListCode += namedImportListCode ? `, ` : ''

      namedImportListCode +=
        importName === localName ? importName : `${importName} as ${localName}`
    }
  }

  importListCode += importListCode && namedImportListCode ? ', ' : ''
  importListCode += namedImportListCode ? `{${namedImportListCode}}` : ''

  if (!importListCode) return null

  return `import ${importListCode} from '${parsedImports.specifier}'`
}
