import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'pathe'
import { createRoutesContext } from './context'
import type { EditableTreeNode } from './extendRoutes'
import { resolveOptions } from '../options'
import {
  createDynamicResolver,
  type EXPERIMENTAL_ResolverDynamic,
} from '../../experimental/route-resolver/resolver-dynamic'
import { normalizeRouteRecord } from '../../experimental/router'
import {
  MatcherPatternPathDynamic,
  MatcherPatternPathStatic,
} from '../../experimental/route-resolver/matchers/matcher-pattern'
import type { RoutesFolderOptionResolved } from '../options'
import type * as RoutesFolderWatcherModule from './RoutesFolderWatcher'
import type { HandlerContext } from './RoutesFolderWatcher'
import { asRoutePath } from './utils'
import { mergeRouteRecord } from '../../experimental/runtime'
import type { RouteRecordRaw } from '../../types'
import { mockWarn } from '../../tests/vitest-mock-warn'

type WatcherEvent = 'add' | 'change' | 'unlink'

const { watchers } = vi.hoisted(() => ({
  watchers: [] as Array<{
    folder: RoutesFolderOptionResolved
    handlers: Map<string, (ctx: HandlerContext) => unknown>
  }>,
}))

// emits the events manually instead of waiting for the file system
vi.mock('./RoutesFolderWatcher', async importOriginal => ({
  ...(await importOriginal<typeof RoutesFolderWatcherModule>()),
  RoutesFolderWatcher: class {
    src: string
    handlers = new Map<string, (ctx: HandlerContext) => unknown>()
    constructor(public folder: RoutesFolderOptionResolved) {
      this.src = folder.src
      watchers.push(this)
    }
    on(event: string, handler: (ctx: HandlerContext) => unknown) {
      this.handlers.set(event, handler)
      return this
    }
    close() {}
  },
}))

function page(definePageArg = '{ props: true }') {
  return `<script setup lang="ts">
defineProps()
definePage(${definePageArg})
</script>
`
}

// the resulting props are tested in e2e/unplugin/hmr
describe('createRoutesContext', () => {
  describe('pages with `definePage({ props: true })`', () => {
    let root: string
    let pagesDir: string
    let invalidated: string[]
    let ctx: ReturnType<typeof createRoutesContext>

    beforeEach(async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      root = await realpath(await mkdtemp(join(tmpdir(), 'vue-router-ctx-')))
      pagesDir = join(root, 'src/pages')
      invalidated = []
      watchers.length = 0
    })

    afterEach(async () => {
      ctx?.stopWatcher()
      vi.useRealTimers()
      await rm(root, { recursive: true, force: true })
    })

    async function writePage(file: string, content: string) {
      const filePath = join(pagesDir, file)
      await mkdir(dirname(filePath), { recursive: true })
      await writeFile(filePath, content)
      return filePath
    }

    async function setup(pages: Record<string, string>) {
      for (const [file, content] of Object.entries(pages)) {
        await writePage(file, content)
      }
      ctx = createRoutesContext(
        resolveOptions({ root, dts: false, logs: false, watch: true })
      )
      ctx.setServerContext({
        invalidate: () => false,
        invalidatePage: filePath => {
          invalidated.push(filePath)
          return false
        },
        updateRoutes: async () => {},
        reload: () => {},
      })
      await ctx.scanPages()
    }

    /**
     * Emits a watcher event and returns the pages it invalidated.
     */
    async function emit(event: WatcherEvent, filePath: string) {
      invalidated = []
      const watcher = watchers[0]!
      await watcher.handlers.get(event)!({
        filePath,
        routePath: asRoutePath(watcher.folder, filePath),
      })
      // let the throttled write of the config files run
      await vi.runAllTimersAsync()
      return invalidated
    }

    /**
     * Transforms the page like Vite does when it loads it.
     */
    async function loadPage(file: string) {
      const filePath = join(pagesDir, file)
      await ctx.definePageTransform(await readFile(filePath, 'utf8'), filePath)
      return filePath
    }

    it('reloads a parent page when a child page adds a param', async () => {
      await setup({ 'users.vue': page(), 'users/index.vue': page('{}') })
      const parent = await loadPage('users.vue')

      const child = await writePage('users/[id].vue', page('{}'))
      expect(await emit('add', child)).toContain(parent)
    })

    it('reloads a parent page when a child page with a param is removed', async () => {
      await setup({ 'users.vue': page(), 'users/[id].vue': page('{}') })
      const parent = await loadPage('users.vue')

      const child = join(pagesDir, 'users/[id].vue')
      await rm(child)
      expect(await emit('unlink', child)).toContain(parent)
    })

    it('reloads a child page when its parent changes its path params', async () => {
      await setup({ 'users.vue': page('{}'), 'users/[id].vue': page() })
      const child = await loadPage('users/[id].vue')

      const parent = await writePage(
        'users.vue',
        page(`{ path: '/teams/:team' }`)
      )
      expect(await emit('change', parent)).toContain(child)
    })

    it('reloads a child page when its parent adds query params', async () => {
      await setup({ 'users.vue': page('{}'), 'users/[id].vue': page() })
      const child = await loadPage('users/[id].vue')

      const parent = await writePage(
        'users.vue',
        page(`{ params: { query: { sort: {} } } }`)
      )
      expect(await emit('change', parent)).toContain(child)
    })

    it('does not reload pages whose props did not change', async () => {
      await setup({ 'users.vue': page(), 'users/[id].vue': page() })
      const parent = await loadPage('users.vue')
      const child = await loadPage('users/[id].vue')

      const grandChild = await writePage('users/[id]/edit.vue', page('{}'))
      const reloaded = await emit('add', grandChild)
      expect(reloaded).not.toContain(parent)
      expect(reloaded).not.toContain(child)
    })

    it('does not reload pages that no longer use `props: true`', async () => {
      await setup({ 'users.vue': page(), 'users/index.vue': page('{}') })
      const parent = await loadPage('users.vue')
      await writePage('users.vue', page('{}'))
      await emit('change', parent)
      await loadPage('users.vue')

      const child = await writePage('users/[id].vue', page('{}'))
      expect(await emit('add', child)).not.toContain(parent)
    })
  })

  describe('scanPages', () => {
    let root: string

    beforeEach(async () => {
      root = await realpath(await mkdtemp(join(tmpdir(), 'vue-router-ctx-')))
      await mkdir(join(root, 'src/pages'), { recursive: true })
      await writeFile(join(root, 'src/pages/index.vue'), page('{}'))
    })

    afterEach(async () => {
      await rm(root, { recursive: true, force: true })
    })

    it('scans the pages again after the watchers stop', async () => {
      const ctx = createRoutesContext(
        resolveOptions({ root, dts: false, logs: false })
      )
      await ctx.scanPages(true)
      ctx.stopWatcher()

      await writeFile(join(root, 'src/pages/about.vue'), page('{}'))
      await rm(join(root, 'src/pages/index.vue'))
      await ctx.scanPages(false)

      const routes = ctx.generateRoutes()
      expect(routes).toContain(`path: '/about'`)
      expect(routes).not.toContain(`path: '/'`)
    })
  })

  describe('definePage() meta', () => {
    let root: string

    beforeEach(async () => {
      root = await realpath(await mkdtemp(join(tmpdir(), 'vue-router-ctx-')))
      await mkdir(join(root, 'src/pages'), { recursive: true })
    })

    afterEach(async () => {
      await rm(root, { recursive: true, force: true })
    })

    async function createContext(
      definePageArg: string,
      extendRoute: (route: EditableTreeNode) => void
    ) {
      await writeFile(
        join(root, 'src/pages/index.vue'),
        `<route lang="json">{ "meta": { "shared": "block", "block": 1 } }</route>
${page(definePageArg)}`
      )
      const ctx = createRoutesContext(
        resolveOptions({ root, dts: false, logs: false, extendRoute })
      )
      await ctx.scanPages(false)
      return ctx
    }

    async function generateRoutes(
      definePageArg: string,
      extendRoute: (route: EditableTreeNode) => void
    ) {
      return (await createContext(definePageArg, extendRoute)).generateRoutes()
    }

    /**
     * Evaluates the generated routes with their `?definePage` modules.
     */
    async function evaluateRoutes(
      ctx: ReturnType<typeof createRoutesContext>,
      pageGlobals: Record<string, unknown> = {}
    ) {
      const code = ctx.generateRoutes()
      const names: string[] = []
      const pages: unknown[] = []
      for (const [, name, id] of code.matchAll(
        /^import (\w+) from '(.+\?definePage.*)'$/gm
      )) {
        const filePath = id!.split('?')[0]!
        const result = (await ctx.definePageTransform(
          await readFile(filePath, 'utf8'),
          id!
        )) as { code: string }
        names.push(name!)
        pages.push(
          new Function(
            ...Object.keys(pageGlobals),
            result.code.replace('export default', 'return')
          )(...Object.values(pageGlobals))
        )
      }
      const js = code
        .replace(/^import .*$/gm, '')
        .replaceAll('import.meta.hot', 'undefined')
        .replace(/^export /gm, '')
      return new Function(
        '_mergeRouteRecord',
        ...names,
        `${js}\nreturn routes`
      )(mergeRouteRecord, ...pages) as RouteRecordRaw[]
    }

    async function loadRoutes(
      definePageArg: string,
      extendRoute: (route: EditableTreeNode) => void,
      pageGlobals?: Record<string, unknown>
    ) {
      return evaluateRoutes(
        await createContext(definePageArg, extendRoute),
        pageGlobals
      )
    }

    it('is visible in extendRoute()', async () => {
      const seen: unknown[] = []
      const routes = await generateRoutes(
        `{ meta: { stacks: ['a'], shared: 'definePage' } }`,
        route => {
          seen.push(route.meta)
          for (const path of (route.meta.stacks as string[] | undefined) ??
            []) {
            route.insert(path, route.component!)
          }
          route.addToMeta({ extended: true })
        }
      )

      expect(seen[0]).toEqual({ shared: 'definePage', block: 1, stacks: ['a'] })
      expect(routes).toContain(`path: 'a'`)
      expect(routes).toContain(`"shared": "definePage"`)
      expect(routes).toContain(`"extended": true`)
      // the static meta is generated once, without a runtime import
      expect(routes.match(/"stacks"/g)).toHaveLength(1)
      expect(routes).not.toContain('definePage&')
    })

    it('replaces meta between named views like the runtime merge', async () => {
      await writeFile(
        join(root, 'src/pages/index.vue'),
        page(`{ meta: { tags: ['a'], nested: { a: 1 }, shared: 'default' } }`)
      )
      await writeFile(
        join(root, 'src/pages/index@aux.vue'),
        page(`{ meta: { tags: ['b'], nested: { b: 2 }, shared: 'aux' } }`)
      )
      const ctx = createRoutesContext(
        resolveOptions({ root, dts: false, logs: false })
      )
      await ctx.scanPages(false)

      const [route] = await evaluateRoutes(ctx)
      expect(route!.meta).toEqual({
        tags: ['b'],
        nested: { b: 2 },
        shared: 'aux',
      })
    })

    it('deeply merges addToMeta()', async () => {
      const [route] = await loadRoutes(
        `{ meta: { nested: { a: 1 } } }`,
        route => route.addToMeta({ nested: { b: 2 } })
      )

      expect(route!.meta).toEqual({
        shared: 'block',
        block: 1,
        nested: { a: 1, b: 2 },
      })
    })

    describe('values that only exist at runtime', () => {
      mockWarn()

      it('warns when build-time code reads them', async () => {
        const routes = await generateRoutes(
          `{ meta: { stacks: STACKS, title: 'Home' } }`,
          route => {
            expect(route.meta.title).toBe('Home')
            expect(route.meta.stacks).toBeUndefined()
          }
        )

        expect('"stacks"').toHaveBeenWarnedTimes(1)
        expect(routes).toContain('definePage&')
      })

      it('lose against extendRoute()', async () => {
        const [route] = await loadRoutes(
          `{ props: () => ({}), meta: { title: 's' + 'tr', kept: 's' + 'tr' } }`,
          route => {
            route.props = true
            route.addToMeta({ title: 'edit' })
            // no warning once set at build time
            expect(route.meta.title).toBe('edit')
          }
        )

        expect(route!.props).toBe(true)
        expect(route!.meta).toEqual({
          shared: 'block',
          block: 1,
          title: 'edit',
          kept: 'str',
        })
      })

      it('lose against addToMeta() whatever their shape', async () => {
        const runtimeMeta = { title: 'runtime', kept: 'runtime' }
        for (const meta of [
          'runtimeMeta',
          '{ ...runtimeMeta }',
          '{ title: "static", ...runtimeMeta }',
        ]) {
          const [route] = await loadRoutes(
            `{ meta: ${meta} }`,
            route => route.addToMeta({ title: 'edit' }),
            { runtimeMeta }
          )

          expect(route!.meta).toEqual({
            shared: 'block',
            block: 1,
            title: 'edit',
            kept: 'runtime',
          })
        }
      })

      it('are discarded when extendRoute() replaces meta', async () => {
        const [route] = await loadRoutes(
          `{ meta: { title: 's' + 'tr' } }`,
          route => {
            route.meta = { only: true }
          }
        )

        expect(route!.meta).toEqual({ only: true })
      })

      it('are ignored when the top-level property is dynamic', async () => {
        const defaults = { meta: { old: true }, redirect: '/' }
        for (const [definePageArg, pageGlobals] of [
          // these could provide `meta` at runtime, so they are ignored
          [`{ ...defaults }`, { defaults }],
          [`{ [key]: { old: true } }`, { key: 'meta' }],
        ] as const) {
          const [route] = await loadRoutes(
            definePageArg,
            route => {
              route.meta = { only: true }
            },
            pageGlobals
          )

          expect(route!.meta).toEqual({ only: true })
          // the whole unsupported property is ignored
          expect(route!.redirect).toBeUndefined()
          expect('VUE_ROUTER_B0040').toHaveBeenWarned()
        }
      })
    })
  })

  describe('dynamic resolver HMR', () => {
    let root: string
    let ctx: ReturnType<typeof createRoutesContext>

    interface HotContext {
      data: { router: unknown }
      callback?: (mod: { resolver: EXPERIMENTAL_ResolverDynamic }) => void
      accept(
        callback: (mod: { resolver: EXPERIMENTAL_ResolverDynamic }) => void
      ): void
      invalidate(message: string): void
    }

    function createHotContext(data: HotContext['data']): HotContext {
      const hot: HotContext = {
        data,
        accept(callback) {
          hot.callback = callback
        },
        invalidate() {},
      }
      return hot
    }

    /**
     * Evaluates a generated resolver module like Vite does.
     */
    function loadResolverModule(code: string, hot: HotContext) {
      const js = code
        // the helpers are provided as arguments
        .replace(/^import .*$/gm, '')
        .replaceAll('import.meta.hot', '__hot')
        .replaceAll('export const resolver =', 'const resolver =')
        .replaceAll(
          'export function handleHotUpdate',
          'function handleHotUpdate'
        )

      return new Function(
        '__hot',
        'createDynamicResolver',
        'normalizeRouteRecord',
        'MatcherPatternPathStatic',
        'MatcherPatternPathDynamic',
        `${js}\nreturn resolver`
      )(
        hot,
        createDynamicResolver,
        normalizeRouteRecord,
        MatcherPatternPathStatic,
        MatcherPatternPathDynamic
      ) as EXPERIMENTAL_ResolverDynamic
    }

    beforeEach(async () => {
      root = await realpath(await mkdtemp(join(tmpdir(), 'vue-router-ctx-')))
      await mkdir(join(root, 'src/pages'), { recursive: true })
      await writeFile(
        join(root, 'src/pages/about.vue'),
        '<template><div /></template>'
      )
      ctx = createRoutesContext(
        resolveOptions({ root, dts: false, logs: false, resolver: 'dynamic' })
      )
      await ctx.scanPages(false)
    })

    afterEach(async () => {
      ctx.stopWatcher()
      await rm(root, { recursive: true, force: true })
    })

    it('rebinds runtime parent and alias references to the regenerated route', () => {
      const router = {
        currentRoute: { value: { path: '/', query: {}, hash: '' } },
        _hmrReplaceResolver: vi.fn(),
        replace: vi.fn(),
      }
      const data = { router }
      const hot = createHotContext(data)
      const resolver = loadResolverModule(ctx.generateResolver(), hot)
      const about = resolver.getRoute('/about')!
      const alias = resolver.addRoute({
        name: about.name,
        path: '/about-alias',
        components: {},
        aliasOf: about,
      })
      const child = resolver.addRoute({
        name: 'about-child',
        path: '/about-child',
        components: {},
        parent: about,
      })

      // Vite evaluates the new module and calls the old module's accept callback
      const mod = {
        resolver: loadResolverModule(
          ctx.generateResolver(),
          createHotContext(data)
        ),
      }
      hot.callback!({ resolver: mod.resolver })

      expect(child.parent).toBe(mod.resolver.getRoute('/about'))
      expect(alias.aliasOf).toBe(mod.resolver.getRoute('/about'))
      // removeRoute() also removes the records whose parent or aliasOf chain
      // includes it
      mod.resolver.removeRoute('/about')
      expect(mod.resolver.getRoutes()).not.toContain(alias)
      expect(mod.resolver.getRoutes()).not.toContain(child)
    })
  })
})
