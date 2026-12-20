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
import { babelParse } from '@vue-macros/common'
import { promises as fs } from 'node:fs'
import { parse as parsePathe, relative, resolve } from 'pathe'
import { camelCase } from 'scule'
import type { Program, VariableDeclaration } from '@babel/types'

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
 * Identifier of a normalized param parser, e.g. `_normalized_PARAM_PARSER__date`.
 */
function getParamParserVarName(key: string): string {
  return `_normalized_PARAM_PARSER__${getParamParserId(key)}`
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
const PARSER_DEFINERS = [RAW_PARAM_PARSER_DEFINER, QUERY_PARSER_DEFINER]
const PARAM_PARSER_MODULE = 'vue-router/experimental'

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
  return getParserDefiner(source, filename) === RAW_PARAM_PARSER_DEFINER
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
  return getParserDefiner(source, filename) === QUERY_PARSER_DEFINER
}

/**
 * Name of the definer in {@link PARSER_DEFINERS} that creates the `parser`
 * export, if any.
 */
function getParserDefiner(
  source: string,
  filename: string
): string | undefined {
  let ast: Program
  try {
    ast = babelParse(source, /\.tsx?$/.test(filename) ? 'ts' : 'js')
  } catch {
    return
  }

  // local name -> definer, to support aliased imports
  const definers = new Map<string, string>()
  for (const node of ast.body) {
    if (
      node.type !== 'ImportDeclaration' ||
      node.source.value !== PARAM_PARSER_MODULE
    ) {
      continue
    }
    for (const spec of node.specifiers) {
      if (
        spec.type === 'ImportSpecifier' &&
        spec.imported.type === 'Identifier' &&
        PARSER_DEFINERS.includes(spec.imported.name)
      ) {
        definers.set(spec.local.name, spec.imported.name)
      }
    }
  }
  if (!definers.size) return

  const getDefinerOfInit = ({
    init,
  }: VariableDeclaration['declarations'][number]) =>
    init?.type === 'CallExpression' && init.callee.type === 'Identifier'
      ? definers.get(init.callee.name)
      : undefined

  // variables exported later, e.g. `const p = defineQueryParser(); export { p as parser }`
  const locals = new Map<string, string>()
  for (const node of ast.body) {
    if (node.type !== 'VariableDeclaration') continue
    for (const declarator of node.declarations) {
      const definer = getDefinerOfInit(declarator)
      if (definer && declarator.id.type === 'Identifier') {
        locals.set(declarator.id.name, definer)
      }
    }
  }

  for (const node of ast.body) {
    if (node.type !== 'ExportNamedDeclaration') continue
    // the source module would need to be read: runtime still works, but the
    // generated types may not match
    if (node.source) {
      if (
        node.specifiers.some(
          spec =>
            spec.type === 'ExportSpecifier' &&
            spec.exported.type === 'Identifier' &&
            spec.exported.name === 'parser'
        )
      ) {
        diagnostics.VUE_ROUTER_B0018({ filename, source: node.source.value })
      }
      continue
    }
    // `export const parser = defineQueryParser()`
    if (node.declaration?.type === 'VariableDeclaration') {
      for (const declarator of node.declaration.declarations) {
        if (
          declarator.id.type === 'Identifier' &&
          declarator.id.name === 'parser'
        ) {
          return getDefinerOfInit(declarator)
        }
      }
      continue
    }
    for (const spec of node.specifiers) {
      if (
        spec.type === 'ExportSpecifier' &&
        spec.exported.type === 'Identifier' &&
        spec.exported.name === 'parser' &&
        spec.local.type === 'Identifier'
      ) {
        return locals.get(spec.local.name)
      }
    }
  }
  return undefined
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
  const definer = getParserDefiner(
    await fs.readFile(filePath, 'utf8'),
    filePath
  )
  paramParsers.set(parsePathe(file).name, {
    filePath,
    isRaw: definer === RAW_PARAM_PARSER_DEFINER,
    isQuery: definer === QUERY_PARSER_DEFINER,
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
  for (const { parser, routePath } of collectMissingParamParsers(
    tree,
    paramParsers
  )) {
    diagnostics.VUE_ROUTER_B0019({ parser, fullPath: routePath })
  }
}

/**
 * Registry entry of the parser of `param`. Query parsers only apply in
 * `params.query.$parsers`, and only them.
 */
export function getParserEntry(
  param: TreeParam | TreeQueryParser,
  paramParsers: ParamParserRegistry
): ParamParserEntry | undefined {
  const entry = param.parser ? paramParsers.get(param.parser) : undefined
  return entry && !!entry.isQuery === (param.type === 'query-parser')
    ? entry
    : undefined
}

/**
 * Whether the parser of `param` is neither registered nor native.
 */
export function isMissingParser(
  param: TreeParam | TreeQueryParser,
  paramParsers: ParamParserRegistry
): boolean {
  return (
    !!param.parser &&
    !getParserEntry(param, paramParsers) &&
    (param.type === 'query-parser' ||
      !NATIVE_PARAM_PARSERS.includes(param.parser))
  )
}

/**
 * Names of the registered parsers that `params` use, without duplicates.
 */
export function getUsedParsers(
  params: Array<TreeParam | TreeQueryParser>,
  paramParsers: ParamParserRegistry
): string[] {
  const used = new Set<string>()
  for (const param of params) {
    if (getParserEntry(param, paramParsers)) used.add(param.parser!)
  }
  return Array.from(used)
}

export interface MissingParamParser {
  parser: string
  routePath: string
  filePaths: string[]
}

/**
 * Names of the registered parsers that the routes of `tree` use.
 */
export function collectUsedParamParserNames(
  tree: TreeNode,
  paramParsers: ParamParserRegistry
): Set<string> {
  return new Set(
    tree
      .getChildrenDeepSorted()
      .flatMap(node =>
        getUsedParsers(
          [...node.params, ...node.value.queryParsers],
          paramParsers
        )
      )
  )
}

export function collectMissingParamParsers(
  tree: TreeNode,
  paramParsers: ParamParserRegistry
): MissingParamParser[] {
  const missing: MissingParamParser[] = []
  for (const node of tree.getChildrenDeepSorted()) {
    for (const param of [...node.params, ...node.value.queryParsers]) {
      if (isMissingParser(param, paramParsers)) {
        missing.push({
          parser: param.parser!,
          routePath: node.fullPath,
          filePaths: Array.from(node.value.components.values()),
        })
      }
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
      if (getParserEntry(param, paramParsers)) {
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
  if (getParserEntry(param, paramParsers)) {
    return getParamParserVarName(param.parser)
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
      `const ${getParamParserVarName(key)} = _normalizeParamParser(PARAM_PARSER__${id})`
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
