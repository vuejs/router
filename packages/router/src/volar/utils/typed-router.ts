import { basename } from 'pathe'
import type TS from 'typescript'
import { toStringLiteral } from '../../unplugin/utils'

export interface ScriptSetup {
  lang: string
  ast: TS.SourceFile
}

export interface ScriptWriter {
  insertBefore(offset: number, code: string): void
  insertAfter(offset: number, code: string): void
}

export function createTypedRouter(ts: typeof TS, filePath: string) {
  const path = toStringLiteral(filePath)
  const typeParam = `<import('vue-router/auto-routes')._RouteNamesForFilePath<${path}>>`
  const routeType = `ReturnType<typeof import('vue-router').useRoute${typeParam}>`
  const routeProps = `import('vue-router/experimental')._RoutePropsForFilePath<${path}>`

  // vue-tsc nodes have no methods and no `Identifier.text` (#3038), TS 7
  // `typescript/ast` has no `ts.forEachChild()` and no `ts.idText()`
  const forEachChild: typeof ts.forEachChild =
    ts.forEachChild ?? ((node, cb) => node.forEachChild(cb))
  const idText = (id: TS.Identifier) => id.text ?? ts.idText(id)

  return { routeType, rewrite }

  function rewrite(
    { ast, lang }: ScriptSetup,
    writer: ScriptWriter,
    target: 'volar' | 'content-mapper'
  ) {
    const isJs = lang.startsWith('js')
    let inferredProps: string | undefined

    // `definePage()` can come after `defineProps()`
    const hasPropsTrue =
      !isJs &&
      ast.statements.some(
        statement =>
          ts.isExpressionStatement(statement) &&
          isDefinePageCall(statement.expression) &&
          getPropsOption(statement.expression)?.kind ===
            ts.SyntaxKind.TrueKeyword
      )

    forEachChild(ast, function visit(node) {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        idText(node.expression) === 'useRoute' &&
        !node.typeArguments &&
        !node.arguments.length
      ) {
        if (!isJs) {
          writer.insertAfter(node.expression.end, typeParam)
        } else if (target === 'volar') {
          writer.insertBefore(getStart(node, ast), '(')
          writer.insertAfter(
            node.end,
            ` as ReturnType<typeof useRoute${typeParam}>)`
          )
        } else {
          // The mapper keeps JavaScript blocks as JavaScript.
          writer.insertBefore(
            getStart(node, ast),
            `/** @type {${routeType}} */ (`
          )
          writer.insertAfter(node.end, ')')
        }
      } else if (
        !isJs &&
        ts.isTypeQueryNode(node) &&
        ts.isIdentifier(node.exprName) &&
        idText(node.exprName) === 'useRoute' &&
        !node.typeArguments
      ) {
        // Without type arguments, `typeof useRoute` falls back to every route.
        writer.insertAfter(node.exprName.end, typeParam)
      } else if (
        !isJs &&
        isDefinePageCall(node) &&
        !node.typeArguments &&
        node.arguments.length === 1
      ) {
        const props = getPropsOption(node)
        // The self import is costly and only needed to check page props.
        const component =
          props && props.kind !== ts.SyntaxKind.FalseKeyword
            ? `, typeof import(${toStringLiteral(`./${basename(filePath)}`)}).default`
            : ''
        writer.insertAfter(node.expression.end, `<${path}${component}>`)
      } else if (
        hasPropsTrue &&
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        idText(node.expression) === 'defineProps' &&
        !node.arguments.length
      ) {
        const typeArg = node.typeArguments?.[0]
        if (typeArg) {
          writer.insertBefore(getStart(typeArg, ast), `${routeProps} & (`)
          writer.insertAfter(typeArg.end, ')')
        } else {
          writer.insertAfter(node.expression.end, `<${routeProps}>`)
          inferredProps = routeProps
        }
      } else {
        forEachChild(node, visit)
      }
    })
    return inferredProps
  }

  function getStart(node: TS.Node, ast: TS.SourceFile) {
    // NOTE: internal in TS 6 (also used by volar), public in TS 7. Unlike
    // `node.getStart()`, it works on the AST nodes of every host.
    return (ts as any).getTokenPosOfNode(node, ast) as number
  }

  function isDefinePageCall(node: TS.Node): node is TS.CallExpression {
    return (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      idText(node.expression) === 'definePage'
    )
  }

  function getPropsOption(call: TS.CallExpression) {
    const [arg] = call.arguments
    if (!arg || !ts.isObjectLiteralExpression(arg)) return
    for (const prop of arg.properties) {
      if (
        ts.isPropertyAssignment(prop) &&
        (ts.isIdentifier(prop.name)
          ? idText(prop.name)
          : ts.isStringLiteral(prop.name) && prop.name.text) === 'props'
      ) {
        return prop.initializer
      }
    }
    return undefined
  }
}
