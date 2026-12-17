import { describe, expect, it } from 'vitest'
import { createRouteTree } from '../core/tree'
import { EditableTreeNode } from '../core/extendRoutes'
import { generateResolverModule } from './generateResolverModule'

describe('generateResolverModule', () => {
  it('generates a module with imports, the resolver, and HMR for a route tree', () => {
    const tree = createRouteTree()
    tree.insert('index', '/pages/index.vue')
    new EditableTreeNode(tree.insert('about', '/pages/about.vue')).addAlias([
      '/about-us',
    ])

    expect(generateResolverModule(tree)).toMatchInlineSnapshot(`
      "import { createFixedResolver, MatcherPatternPathStatic, MatcherPatternPathDynamic, normalizeRouteRecord } from 'vue-router/experimental'



      const __route_0 = normalizeRouteRecord({
        name: '/',
        path: new MatcherPatternPathStatic('/'),
        components: {
          'default': () => import('/pages/index.vue')
        },
      })

      const __route_1 = normalizeRouteRecord({
        name: '/about',
        path: new MatcherPatternPathStatic('/about', true),
        components: {
          'default': () => import('/pages/about.vue')
        },
      })
      const __route_2 = normalizeRouteRecord({
        ...__route_1,
        path: new MatcherPatternPathStatic('/about-us', true),
        aliasOf: __route_1,
      })

      export const resolver = createFixedResolver([
        __route_1,  // /about
        __route_2,  // /about-us
        __route_0,  // /
      ])


      export function handleHotUpdate(_router, _hotUpdateCallback) {
        if (import.meta.hot) {
          import.meta.hot.data.router = _router
          import.meta.hot.data.router_hotUpdateCallback = _hotUpdateCallback
        }
      }

      if (import.meta.hot) {
        import.meta.hot.accept((mod) => {
          const router = import.meta.hot.data.router
          if (!router) {
            import.meta.hot.invalidate('[vue-router:HMR] Cannot replace the resolver because there is no active router. Reloading.')
            return
          }
          router._hmrReplaceResolver(mod.resolver)
          // call the hotUpdateCallback for custom updates
          import.meta.hot.data.router_hotUpdateCallback?.(mod.resolver)
          const route = router.currentRoute.value
          router.replace({
            path: route.path,
            query: route.query,
            hash: route.hash,
            force: true
          })
        })
      }"
    `)
  })

  it('creates a dynamic resolver with the path options of the tree', () => {
    const tree = createRouteTree({ caseSensitive: true })
    tree.insert('index', '/pages/index.vue')

    const code = generateResolverModule(tree, { resolver: 'dynamic' })

    expect(code).toContain(
      `import { createDynamicResolver, MatcherPatternPathStatic, MatcherPatternPathDynamic, normalizeRouteRecord } from 'vue-router/experimental'`
    )
    expect(code).toContain(`], { caseSensitive: true })`)
    // HMR keeps the routes added at runtime
    expect(code).toContain('mod.resolver.addRoute(record)')
  })

  it('uses the code of pageComponent() for the views', () => {
    const tree = createRouteTree()
    tree.insert('index', '/pages/index.vue')
    tree.insert('index@aside', '/pages/index@aside.vue')

    const code = generateResolverModule(tree, {
      pageComponent: (filePath, view) =>
        view === 'aside' ? `lazy(${JSON.stringify(filePath)})` : undefined,
    })

    expect(code).toContain(`'default': () => import('/pages/index.vue')`)
    expect(code).toContain(`'aside': lazy("/pages/index@aside.vue")`)
  })
})
