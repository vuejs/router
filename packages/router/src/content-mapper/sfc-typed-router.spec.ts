import { describe, expect, it } from 'vitest'
import { createSourceRewrite, rewritePieceText } from 'muggle-string'
import { createRequire } from 'node:module'
import { loadTypeScript } from '@vue/content-mapper/typescript'
import ts6 from 'typescript'
import { codegen } from './sfc-typed-router'

// The mapper runs on TS 7.1: its `ts` is `typescript/ast`, with other helpers
const ts7 = loadTypeScript(
  createRequire(import.meta.url).resolve('typescript-7/package.json')
) as unknown as typeof ts6

const fileName = '/app/src/pages/users/[id].vue'
const filePath = "'src/pages/users/[id].vue'"
const typeParam = `<import('vue-router/auto-routes')._RouteNamesForFilePath<${filePath}>>`
const routeType = `ReturnType<typeof import('vue-router').useRoute${typeParam}>`
const routeProps = `import('vue-router/experimental')._RoutePropsForFilePath<${filePath}>`

describe.each([
  ['TypeScript 6', ts6],
  ['TypeScript 7', ts7],
])('sfc-typed-router content mapper plugin (%s)', (_, ts) => {
  function transform(
    content: string,
    { lang = 'ts', rootDir }: { lang?: string; rootDir?: string } = {}
  ) {
    const ast = ts.createSourceFile(
      fileName,
      content,
      ts.ScriptTarget.Latest,
      false,
      lang === 'js' ? ts.ScriptKind.JS : ts.ScriptKind.TS
    )
    const plugin = codegen(
      { ts, fileName, ir: { scriptSetup: { lang, ast } } },
      {
        projectDirectory: '/app',
        config: rootDir ? { options: { rootDir } } : {},
      }
    )
    const scriptSetup = createSourceRewrite({ content })
    plugin.rewrite({ scriptSetup })
    let code = ''
    scriptSetup.render(0, content.length, piece => {
      code += rewritePieceText(piece)
    })
    return { code, props: plugin.props() }
  }

  it('uses the tsconfig directory for calls and type queries', () => {
    const { code } = transform(
      'const route: ReturnType<typeof useRoute> = useRoute()'
    )
    expect(code).toContain(
      `ReturnType<typeof useRoute${typeParam}> = useRoute${typeParam}()`
    )
  })

  it.each(['./src', '/app/src'])('resolves rootDir %s', rootDir => {
    const { code } = transform('useRoute()', { rootDir })
    expect(code).toContain("_RouteNamesForFilePath<'pages/users/[id].vue'>")
  })

  it('uses a JSDoc cast in JavaScript', () => {
    const { code } = transform('const route = useRoute()', { lang: 'js' })
    expect(code).toContain(`/** @type {${routeType}} */ (useRoute())`)
  })

  it('types $route in a template without a script', () => {
    const plugin = codegen(
      { ts, fileName, ir: {} },
      { projectDirectory: '/app', config: {} }
    )
    expect(plugin.templateContext()).toEqual([`{ $route: ${routeType} }`])
  })

  it.each(['props', "'props'"])(
    'exposes route params as component props with %s: true',
    key => {
      const { code, props } = transform(
        `defineProps()\ndefinePage({ ${key}: true })`
      )
      expect(code).toContain(`defineProps<${routeProps}>()`)
      expect(code).toContain(
        `definePage<${filePath}, typeof import('./[id].vue').default>`
      )
      expect(props).toEqual([{ type: routeProps }])
    }
  )

  it('keeps declared props without adding the route params twice', () => {
    const { code, props } = transform(
      'defineProps<A | B>()\ndefinePage({ props: true })'
    )
    expect(code).toContain(`defineProps<${routeProps} & (A | B)>()`)
    expect(props).toEqual([])
  })
})
