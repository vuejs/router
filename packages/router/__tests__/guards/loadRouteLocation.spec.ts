import { loadRouteLocation } from '../../src/navigationGuards'
import type { RouteRecordRaw } from '../../src/types'
import { components } from '../utils'
import type { RouteLocationRaw } from '../../src/typed-routes'
import { createMemoryHistory } from '../../src/history/memory'
import { createRouter } from '../../src/router'
import type { FunctionalComponent } from 'vue'
import { describe, expect, it } from 'vitest'
import { isRouteComponent } from '../../src/utils'

const FunctionalHome: FunctionalComponent = () => null
FunctionalHome.displayName = 'Home'

const FunctionalWithProps: FunctionalComponent<{ id: string }> = props =>
  props.id
FunctionalWithProps.props = ['id']

const lazyHome = async () => components.Home
const lazyFunctionalHome = async () => FunctionalHome

describe('loadRouteLocation', () => {
  function loadRoute(routes: RouteRecordRaw[], to: RouteLocationRaw = '/') {
    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    })
    return loadRouteLocation(router.resolve(to))
  }

  /**
   * Loads a location and checks that all of its components are resolved.
   *
   * @param routes - routes of the router
   * @param componentCount - expected number of components in the location
   * @param to - location to load
   */
  async function expectLoadedComponents(
    routes: RouteRecordRaw[],
    componentCount = 1,
    to: RouteLocationRaw = '/'
  ) {
    const loaded = await loadRoute(routes, to)
    const loadedComponents = loaded.matched.flatMap(record =>
      Object.values(record.components ?? {})
    )
    expect(loadedComponents).toHaveLength(componentCount)
    expect(loadedComponents.every(isRouteComponent)).toBe(true)
  }

  it('fallthrough non promises', async () => {
    await expectLoadedComponents([{ path: '/', component: components.Home }])
    await expectLoadedComponents([{ path: '/', component: FunctionalHome }])
    await expectLoadedComponents([
      { path: '/', components: { name: FunctionalHome } },
    ])
    await expectLoadedComponents([
      { path: '/', component: FunctionalWithProps },
    ])
  })

  it('resolves simple promises', async () => {
    await expectLoadedComponents([{ path: '/', component: lazyHome }])
    await expectLoadedComponents([{ path: '/', component: lazyFunctionalHome }])
    await expectLoadedComponents([
      { path: '/', components: { name: lazyFunctionalHome } },
    ])
  })

  it('works with nested routes', async () => {
    await expectLoadedComponents(
      [
        {
          path: '/',
          component: lazyHome,
          children: [
            {
              path: '',
              component: lazyHome,
              children: [
                {
                  path: '',
                  component: lazyHome,
                  children: [{ path: '', components: { name: lazyHome } }],
                },
              ],
            },
          ],
        },
      ],
      4
    )
  })

  describe('mods', () => {
    const mod = {
      default: components.Home,
      __esModule: true,
      custom: true,
    }
    const mod2 = {
      default: FunctionalHome,
      __esModule: true,
      custom: true,
    }

    it('preserves resolved modules', async () => {
      const loaded = await loadRoute([
        { path: '/', component: async () => mod },
      ])
      // mods follow the same structure as components
      expect(loaded.matched[0]?.mods).toEqual({ default: mod })
      expect(loaded.matched[0]?.mods.default).toBe(mod)
    })

    it('preserves resolved modules for named components', async () => {
      const loaded = await loadRoute([
        {
          path: '/',
          components: { default: async () => mod2, name: async () => mod },
        },
      ])
      expect(loaded.matched[0]?.mods).toEqual({ default: mod2, name: mod })
      expect(loaded.matched[0]?.mods.name).toBe(mod)
      expect(loaded.matched[0]?.mods.default).toBe(mod2)
    })
  })

  it('throws with non loadable routes', async () => {
    await expect(
      loadRoute([{ path: '/', redirect: '/foo' }])
    ).rejects.toThrowError('Cannot load a route that redirects')
  })

  it('works with nested routes with redirect', async () => {
    await expectLoadedComponents(
      [
        {
          path: '/',
          redirect: '/foo',
          children: [{ path: 'foo', component: lazyHome }],
        },
      ],
      1,
      '/foo'
    )
    await expectLoadedComponents(
      [
        {
          path: '/',
          children: [
            { path: '', redirect: '/foo' },
            { path: 'foo', component: lazyHome },
          ],
        },
      ],
      1,
      '/foo'
    )
  })

  // the record is at /a and its alias at /
  describe.each(['/', '/a'])('alias record loaded through %s', to => {
    it('resolves the components', async () => {
      await expectLoadedComponents(
        [{ path: '/a', alias: '/', component: lazyHome }],
        1,
        to
      )
      await expectLoadedComponents(
        [{ path: '/a', alias: '/', component: lazyFunctionalHome }],
        1,
        to
      )
      await expectLoadedComponents(
        [{ path: '/a', alias: '/', components: { name: lazyFunctionalHome } }],
        1,
        to
      )
    })
  })
})
