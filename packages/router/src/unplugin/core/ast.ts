import { babelParse } from '@vue/compiler-sfc'
import type { CallExpression, Node, Program } from '@babel/types'
import { extname } from 'pathe'

const TS_LANG_RE = /^[cm]?tsx?$/
const JSX_LANG_RE = /^[cm]?[jt]sx$/

export function getLang(filename: string): string {
  return extname(filename).replace(/^\./, '').replace(/\?.*$/, '')
}

export function parseCode(code: string, lang?: string): Program {
  const plugins: Array<
    | 'typescript'
    | 'jsx'
    | 'decorators-legacy'
    | 'importAttributes'
    | 'deprecatedImportAssert'
    | 'explicitResourceManagement'
  > = ['importAttributes', 'deprecatedImportAssert']

  if (lang && TS_LANG_RE.test(lang)) {
    plugins.push(
      'typescript',
      'decorators-legacy',
      'explicitResourceManagement'
    )
    if (JSX_LANG_RE.test(lang)) {
      plugins.push('jsx')
    }
  } else {
    plugins.push('jsx')
  }

  return babelParse(code, {
    sourceType: 'module',
    plugins,
  }).program
}

export function isCallOf(
  node: Node | null | undefined,
  name: string
): node is CallExpression {
  return (
    !!node &&
    node.type === 'CallExpression' &&
    node.callee.type === 'Identifier' &&
    node.callee.name === name
  )
}

export interface StaticImportSpecifier {
  imported: string
  local: string
  isStringLiteral?: boolean
}

export interface StaticImport {
  specifier: string
  defaultImport?: string
  namespacedImport?: string
  namedImports: StaticImportSpecifier[]
}

export function extractStaticImports(ast: Program): StaticImport[] {
  const imports: StaticImport[] = []

  for (const node of ast.body) {
    if (
      node.type !== 'ImportDeclaration' ||
      node.importKind === 'type' ||
      node.importKind === 'typeof'
    ) {
      continue
    }

    let defaultImport: string | undefined
    let namespacedImport: string | undefined
    const namedImports: StaticImportSpecifier[] = []

    for (const spec of node.specifiers) {
      if (spec.type === 'ImportDefaultSpecifier') {
        defaultImport = spec.local.name
      } else if (spec.type === 'ImportNamespaceSpecifier') {
        namespacedImport = spec.local.name
      } else if (
        spec.type === 'ImportSpecifier' &&
        spec.importKind !== 'type' &&
        spec.importKind !== 'typeof'
      ) {
        if (spec.imported.type === 'Identifier') {
          namedImports.push({
            imported: spec.imported.name,
            local: spec.local.name,
          })
        } else {
          namedImports.push({
            imported: spec.imported.value,
            local: spec.local.name,
            isStringLiteral: true,
          })
        }
      }
    }

    imports.push({
      specifier: node.source.value,
      defaultImport,
      namespacedImport,
      namedImports,
    })
  }

  return imports
}

export function extractStaticImportsFromCode(
  code: string,
  lang?: string
): StaticImport[] {
  if (!code.includes('import')) return []
  try {
    return extractStaticImports(parseCode(code, lang))
  } catch {
    return []
  }
}
