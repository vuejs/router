import type {
  TreeParam,
  TreePathParam,
  TreeQueryParser,
} from '../core/treeNodeValue'
import type { ImportsMap } from '../core/utils'
import type { TreeNode } from '../core/tree'
import { toStringLiteral } from '../utils'
import { diagnostics } from '../diagnostics'
import { glob } from 'tinyglobby'
import { babelParse, walkAST } from '@vue-macros/common'
import { promises as fs } from 'node:fs'
import { parse as parsePathe, relative, resolve } from 'pathe'
import { camelCase } from 'scule'
import type {
  ExportNamedDeclaration,
  ImportDeclaration,
  Program,
  VariableDeclaration,
} from '@babel/types'

/**
 * Custom param parser of a {@link ParamParserRegistry}.
 */
export interface ParamParserEntry {
  /**
   * Absolute path of the file that exports `parser`.
   */
  filePath: string

  /**
   * The `parser` export uses `defineParamParserRaw`. Check it with
   * {@link isRawParamParserSource}. Default: `false`.
   */
  isRaw?: boolean

  /**
   * The `parser` export uses `defineQueryParser`. Check it with
   * {@link isQueryParserSource}. Query parsers can only be used in
   * `params.query.$parsers`. Default: `false`.
   */
  isQuery?: boolean
}

/**
 * Custom param parsers. The key is the name of the parser as written in a
 * route, e.g. `date` in `[when=date]`: the file name without the extension.
 * An entry overrides a native parser with the same name.
 */
export type ParamParserRegistry = Map<string, ParamParserEntry>

/**
 * Part of the generated identifiers of a parser, e.g. `PARAM_PARSER__myDate`.
 * Keys like `my-date` and `myDate` give the same identifier.
 */
function getParamParserId(key: string): string {
  return camelCase(key)
}

function getParamParserTypeName(key: string): `Param_${string}` {
  return `Param_${getParamParserId(key)}`
}

/**
 * Type of the `parser` export of a query parser in the generated types, e.g.
 * `QueryParser_search`.
 */
export function getQueryParserTypeName(key: string): `QueryParser_${string}` {
  return `QueryParser_${getParamParserId(key)}`
}

/**
 * Identifier of an imported query parser, e.g. `QUERY_PARSER__search`.
 */
export function getQueryParserVarName(key: string): `QUERY_PARSER__${string}` {
  return `QUERY_PARSER__${getParamParserId(key)}`
}

// just for type strictness
const _NATIVE_PARAM_PARSERS = ['int', 'bool', 'string'] as const
export const NATIVE_PARAM_PARSERS = _NATIVE_PARAM_PARSERS as readonly string[]
const NATIVE_PARAM_PARSERS_TYPES = {
  int: 'number',
  bool: 'boolean',
  string: 'string',
} satisfies Record<(typeof _NATIVE_PARAM_PARSERS)[number], string>

const RAW_PARAM_PARSER_DEFINER = 'defineParamParserRaw'
const QUERY_PARSER_DEFINER = 'defineQueryParser'
const PARAM_PARSER_MODULE = 'vue-router/experimental'

function isInitRawCall(
  declarator: VariableDeclaration['declarations'][number],
  rawLocalName: string
): boolean {
  const init = declarator.init
  return (
    !!init &&
    init.type === 'CallExpression' &&
    init.callee.type === 'Identifier' &&
    init.callee.name === rawLocalName
  )
}

/**
 * Detects whether a param parser source file declares its `parser` export via
 * `defineParamParserRaw` (from `vue-router/experimental`). Aliased imports are
 * supported.
 *
 * Returns `false` when the file doesn't import the definer, when the
 * `parser` export uses something else, or when the source can't be parsed.
 * Reports a diagnostic when `parser` is re-exported from another file.
 *
 * @param source - content of the parser file
 * @param filename - selects the TS or JS syntax, used in diagnostics
 */
export function isRawParamParserSource(
  source: string,
  filename: string = 'parser.ts'
): boolean {
  return isParserDefinedWith(source, filename, RAW_PARAM_PARSER_DEFINER)
}

/**
 * Detects whether a parser file declares its `parser` export via
 * `defineQueryParser` (from `vue-router/experimental`). Works like
 * {@link isRawParamParserSource}.
 *
 * @param source - content of the parser file
 * @param filename - selects the TS or JS syntax, used in diagnostics
 */
export function isQueryParserSource(
  source: string,
  filename: string = 'parser.ts'
): boolean {
  return isParserDefinedWith(source, filename, QUERY_PARSER_DEFINER)
}

function isParserDefinedWith(
  source: string,
  filename: string,
  definer: string
): boolean {
  let ast: Program | undefined
  try {
    ast = babelParse(source, /\.tsx?$/.test(filename) ? 'ts' : 'js')
  } catch {
    return false
  }

  // find the local binding for `defineParamParserRaw` imported from
  // `vue-router/experimental`. Aliased imports (`{ defineParamParserRaw as x }`)
  // are supported, so we track the local name rather than the imported name.
  let rawLocalName: string | null = null
  for (const node of ast.body) {
    if (node.type !== 'ImportDeclaration') continue
    const imp = node as ImportDeclaration
    if (imp.source.value !== PARAM_PARSER_MODULE) continue
    for (const spec of imp.specifiers) {
      if (
        spec.type === 'ImportSpecifier' &&
        spec.imported.type === 'Identifier' &&
        spec.imported.name === definer
      ) {
        rawLocalName = spec.local.name
        break
      }
    }
    if (rawLocalName) break
  }

  // no import of the definer means the file cannot use it
  if (!rawLocalName) return false

  // collect top-level variables initialized via the definer so we can
  // detect indirect exports like `const p = defineParamParserRaw(...); export { p as parser }`
  const rawLocals = new Set<string>()
  for (const node of ast.body) {
    if (node.type === 'VariableDeclaration') {
      for (const declarator of node.declarations) {
        if (
          declarator.id.type === 'Identifier' &&
          isInitRawCall(declarator, rawLocalName)
        ) {
          rawLocals.add(declarator.id.name)
        }
      }
    }
  }

  // walk export declarations looking for the `parser` export and check whether
  // it ultimately comes from the definer (inline or via a tracked local)
  let isRaw = false
  walkAST(ast, {
    enter(node) {
      if (isRaw) return
      if (node.type !== 'ExportNamedDeclaration') return
      const exportNode = node as ExportNamedDeclaration
      // re-exports (`export { parser } from '...'`) can't be resolved locally:
      // we'd need to follow the source module to know if it's raw. Warn so the
      // user notices: runtime still works, but the generated types may not match.
      if (exportNode.source) {
        const reExportsParser = exportNode.specifiers.some(
          spec =>
            spec.type === 'ExportSpecifier' &&
            spec.exported.type === 'Identifier' &&
            spec.exported.name === 'parser'
        )
        if (reExportsParser) {
          diagnostics.VUE_ROUTER_B0018({
            filename,
            source: exportNode.source.value,
          })
        }
        return
      }
      // inline form: `export const parser = defineParamParserRaw(...)`
      if (exportNode.declaration?.type === 'VariableDeclaration') {
        const decl = exportNode.declaration as VariableDeclaration
        for (const declarator of decl.declarations) {
          if (
            declarator.id.type === 'Identifier' &&
            declarator.id.name === 'parser' &&
            isInitRawCall(declarator, rawLocalName)
          ) {
            isRaw = true
            return
          }
        }
        return
      }
      // indirect form: `export { someLocal as parser }` where someLocal was
      // initialized via the definer earlier in the file
      for (const spec of exportNode.specifiers) {
        if (
          spec.type === 'ExportSpecifier' &&
          spec.exported.type === 'Identifier' &&
          spec.exported.name === 'parser' &&
          spec.local.type === 'Identifier' &&
          rawLocals.has(spec.local.name)
        ) {
          isRaw = true
          return
        }
      }
    },
  })

  return isRaw
}

/**
 * Reads a param parser file from disk and registers (or replaces) the matching
 * entry in `paramParsers`. Used by both the initial scan and the watcher's
 * `add` handler.
 *
 * @internal
 */
export async function addParamParserToMap(
  file: string,
  folder: string,
  paramParsers: ParamParserRegistry
): Promise<void> {
  const filePath = resolve(folder, file)
  const source = await fs.readFile(filePath, 'utf8')
  paramParsers.set(parsePathe(file).name, {
    filePath,
    isRaw: isRawParamParserSource(source, filePath),
    isQuery: isQueryParserSource(source, filePath),
  })
}

/**
 * Scans a folder for param parser files matching `include` while filtering out `exclude`.
 * Only flat matches are returned (no nested folders). Exported solely to make this
 * filesystem-touching behavior testable.
 *
 * @internal
 */
export function scanParamParserFiles(
  folder: string,
  include: string[],
  exclude: string[]
): Promise<string[]> {
  if (!include.length) return Promise.resolve([])
  return glob(include as string[], {
    cwd: folder,
    onlyFiles: true,
    ignore: exclude as string[],
    expandDirectories: false,
  })
}

export function warnMissingParamParsers(
  tree: TreeNode,
  paramParsers: ParamParserRegistry
) {
  for (const node of tree.getChildrenDeepSorted()) {
    for (const parser of getMissingParsers(node, paramParsers)) {
      diagnostics.VUE_ROUTER_B0019({ parser, fullPath: node.fullPath })
    }
  }
}

/**
 * Whether the parser of `param` is neither registered nor native. Only query
 * parsers are valid in `$parsers`.
 */
export function isMissingParamParser(
  param: TreeParam | TreeQueryParser,
  paramParsers: ParamParserRegistry
): boolean {
  return param.type === 'query-parser'
    ? !isQueryParser(param.parser, paramParsers)
    : !!param.parser &&
        !NATIVE_PARAM_PARSERS.includes(param.parser) &&
        !getParamParserEntry(param.parser, paramParsers)
}

function getMissingParsers(
  node: TreeNode,
  paramParsers: ParamParserRegistry
): string[] {
  const queryParsers = node.value.queryMatchers.filter(
    matcher => matcher.type === 'query-parser'
  )
  return [...node.params, ...queryParsers]
    .filter(param => isMissingParamParser(param, paramParsers))
    .map(param => param.parser!)
}

/**
 * Entry of a param parser in `paramParsers`. Query parsers are ignored: they
 * can only be used in `params.query.$parsers`.
 */
export function getParamParserEntry(
  parser: string,
  paramParsers: ParamParserRegistry
): ParamParserEntry | undefined {
  const entry = paramParsers.get(parser)
  return entry?.isQuery ? undefined : entry
}

/**
 * Whether `parser` names a registered query parser.
 */
export function isQueryParser(
  parser: string,
  paramParsers: ParamParserRegistry
): boolean {
  return !!paramParsers.get(parser)?.isQuery
}

export interface MissingParamParser {
  parser: string
  routePath: string
  filePaths: string[]
}

/**
 * Walks the route tree and returns the set of parser names referenced by any
 * path or query param. Native parser names (`int`, `bool`) and references to
 * parsers not present on disk are included as-is, leaving the decision of
 * how to handle them to the caller.
 */
export function collectUsedParamParserNames(tree: TreeNode): Set<string> {
  const used = new Set<string>()
  for (const node of tree.getChildrenDeepSorted()) {
    for (const param of node.params) {
      if (param.parser) {
        used.add(param.parser)
      }
    }
    for (const matcher of node.value.queryMatchers) {
      if (matcher.type === 'query-parser') used.add(matcher.parser)
    }
  }
  return used
}

export function collectMissingParamParsers(
  tree: TreeNode,
  paramParsers: ParamParserRegistry
): MissingParamParser[] {
  const missing: MissingParamParser[] = []
  for (const node of tree.getChildrenDeepSorted()) {
    for (const parser of getMissingParsers(node, paramParsers)) {
      missing.push({
        parser,
        routePath: node.fullPath,
        filePaths: Array.from(node.value.components.values()),
      })
    }
  }
  return missing
}

/**
 * @param dtsDir - folder of the `.d.ts` file, base of the imports
 */
export function generateParamParsersTypesDeclarations(
  paramParsers: ParamParserRegistry,
  dtsDir: string
) {
  return (
    Array.from(paramParsers)
      .map(([key, { filePath, isQuery }]) => {
        const relativePath = relative(dtsDir, filePath)
        const importPath = relativePath.startsWith('.')
          ? relativePath
          : './' + relativePath
        return isQuery
          ? `type ${getQueryParserTypeName(key)} = typeof import('${importPath}').parser`
          : `type ${getParamParserTypeName(key)} = _ExtractParamParserType<typeof import('${importPath}').parser>`
      })
      // ensure deterministic order for testing, readability and git
      .sort()
      .join('\n')
  )
}

export function generateParamsTypes(
  params: TreeParam[],
  paramParsers: ParamParserRegistry
): Array<string | null> {
  return params.map(param => {
    if (param.parser) {
      if (getParamParserEntry(param.parser, paramParsers)) {
        return getParamParserTypeName(param.parser)
      } else if (param.parser in NATIVE_PARAM_PARSERS_TYPES) {
        return NATIVE_PARAM_PARSERS_TYPES[
          param.parser as keyof typeof NATIVE_PARAM_PARSERS_TYPES
        ]
      }
    }
    return null
  })
}

export function generateParamParserOptions(
  param: TreeParam,
  importsMap: ImportsMap,
  paramParsers: ParamParserRegistry
): string {
  if (!param.parser) return ''

  // we prioritize custom parsers to let users override them
  if (getParamParserEntry(param.parser, paramParsers)) {
    return `_normalized_PARAM_PARSER__${getParamParserId(param.parser)}`
    // 'string' is the implicit default but it's part of NATIVE_PARAM_PARSERS
    // so we need to skip it here
  } else if (param.parser === 'string') {
    return ''
  } else if (NATIVE_PARAM_PARSERS.includes(param.parser)) {
    const varName = `PARAM_PARSER_${param.parser.toUpperCase()}`
    importsMap.add('vue-router/experimental', varName)
    return varName
  }
  return ''
}

/**
 * Import of {@link ParamParserDeclarations}.
 */
export interface ParamParserImport {
  /**
   * Module to import from, e.g. the file path of a parser.
   */
  from: string
  /**
   * Exported name.
   */
  name: string
  /**
   * Local name.
   */
  as: string
}

/**
 * Result of {@link generateParamParserDeclarations}.
 */
export interface ParamParserDeclarations {
  /**
   * One import for each parser, plus `_normalizeParamParser`.
   */
  imports: ParamParserImport[]
  /**
   * Declarations of the parsers referenced by compiled matchers, e.g.
   * `const _normalized_PARAM_PARSER__date = _normalizeParamParser(PARAM_PARSER__date)`.
   */
  code: string
}

/**
 * Generates the declarations of the custom parsers that the code of compiled
 * matchers references, e.g. from `compileTreeNodeMatcher()`. Write the
 * imports before the code.
 *
 * @param paramParsers - custom param parsers
 * @param names - parser names used by the matchers, e.g. their
 * `paramParsers`. Names that are not in `paramParsers` are ignored.
 */
export function generateParamParserDeclarations(
  paramParsers: ParamParserRegistry,
  names: Iterable<string>
): ParamParserDeclarations {
  const usedNames = new Set(names)
  const imports: ParamParserImport[] = []
  const declarations: string[] = []
  // registry order keeps the output stable
  for (const [key, { filePath, isQuery }] of paramParsers) {
    if (!usedNames.has(key)) continue
    // query parsers are already matchers
    if (isQuery) {
      imports.push({
        from: filePath,
        name: 'parser',
        as: getQueryParserVarName(key),
      })
      continue
    }
    const id = getParamParserId(key)
    imports.push({ from: filePath, name: 'parser', as: `PARAM_PARSER__${id}` })
    declarations.push(
      `const _normalized_PARAM_PARSER__${id} = _normalizeParamParser(PARAM_PARSER__${id})`
    )
  }
  if (declarations.length) {
    imports.unshift({
      from: PARAM_PARSER_MODULE,
      name: '_normalizeParamParser',
      as: '_normalizeParamParser',
    })
  }
  return { imports, code: declarations.join('\n') }
}

/**
 * Generates one entry per registered custom parser for the
 * `TypesConfig._ParamParsers` augmentation, e.g.
 * `'date': { type: Param_date }`. Returns an empty array when there are no
 * custom parsers so the consumer can emit an empty object literal.
 */
export function generateCustomParamParsersList(
  paramParsers: ParamParserRegistry
): string[] {
  return Array.from(paramParsers.entries())
    .filter(([, { isQuery }]) => !isQuery)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(
      ([key]) =>
        `${toStringLiteral(key)}: { type: ${getParamParserTypeName(key)} }`
    )
}

/**
 * Generates one entry per registered query parser for the
 * `TypesConfig._QueryParsers` augmentation, e.g.
 * `'search': { parser: QueryParser_search }`.
 */
export function generateQueryParsersList(
  paramParsers: ParamParserRegistry
): string[] {
  return Array.from(paramParsers.entries())
    .filter(([, { isQuery }]) => isQuery)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(
      ([key]) =>
        `${toStringLiteral(key)}: { parser: ${getQueryParserTypeName(key)} }`
    )
}

export function generatePathParamsOptions(
  params: TreePathParam[],
  importsMap: ImportsMap,
  paramParsers: ParamParserRegistry,
  parserParams?: TreePathParam[]
) {
  const paramOptions = params.map(param => {
    // build a lean option list without any optional value
    const optionList: string[] = []
    const parser = generateParamParserOptions(
      parserParams?.find(p => p.paramName === param.paramName) ?? param,
      importsMap,
      paramParsers
    )
    optionList.push(parser || `/* no parser */`)
    if (param.optional || param.repeatable) {
      optionList.push(
        `/* repeatable: ` + (param.repeatable ? `*/ true` : `false */`)
      )
    }
    if (param.optional) {
      optionList.push(
        `/* optional: ` + (param.optional ? `*/ true` : `false */`)
      )
    }
    return `
${param.paramName}: [${optionList.join(', ')}],
`.slice(1, -1)
  })

  return paramOptions.length === 0
    ? '{}'
    : `{
      ${paramOptions.join('\n      ')}
    }`
}
