/**
 * @vitest-environment happy-dom
 */
import { afterAll, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { createRouter } from '../../router'
import { createMemoryHistory } from '../../history/memory'
import { DataLoaderPlugin } from './navigation-guard'
import { defineBasicLoader } from './defineLoader'

// workerd exposes AsyncLocalStorage but throws on enterWith()
// https://github.com/cloudflare/workerd/issues/6924
const getBuiltinModule = vi.hoisted(() => {
  const process = (globalThis as any).process
  const original = process.getBuiltinModule
  process.getBuiltinModule = (id: string) => {
    const mod = original.call(process, id)
    return id === 'node:async_hooks'
      ? {
          ...mod,
          AsyncLocalStorage: class extends mod.AsyncLocalStorage {
            enterWith() {
              throw new Error(
                'asyncLocalStorage.enterWith() is not implemented'
              )
            }
          },
        }
      : mod
  }
  return original
})

afterAll(() => {
  ;(globalThis as any).process.getBuiltinModule = getBuiltinModule
})

// https://github.com/vuejs/router/issues/3088
it('navigates on runtimes without AsyncLocalStorage.enterWith()', async () => {
  const useParent = defineBasicLoader(async to => to.params.id)
  const useChild = defineBasicLoader(async () => {
    const id = await useParent()
    return `child-of-${id}`
  })

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { render: () => null } },
      {
        path: '/u/:id',
        component: { render: () => null },
        meta: { loaders: [useChild] },
      },
    ],
  })
  const app = createSSRApp({ render: () => null })
  app.use(DataLoaderPlugin, { router, isSSR: true })
  app.use(router)

  await expect(router.push('/u/alice')).resolves.toBeUndefined()
  expect(useChild._.getEntry(router).data.value).toBe('child-of-alice')
})
