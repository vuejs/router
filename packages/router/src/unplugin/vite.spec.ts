import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'pathe'
import { createServer, type ServerOptions, type ViteDevServer } from 'vite'
import VueRouter from './vite'

describe('vite plugin', () => {
  let root: string
  let server: ViteDevServer | undefined

  beforeEach(async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'vue-router-vite-')))
    await mkdir(join(root, 'src/pages'), { recursive: true })
    await writeFile(join(root, 'src/pages/index.js'), 'export default {}\n')
  })

  afterEach(async () => {
    await server?.close()
    server = undefined
    await rm(root, { recursive: true, force: true })
  })

  async function createTestServer(watch?: ServerOptions['watch']) {
    server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      server: { port: 0, watch },
      plugins: [
        VueRouter({
          root,
          extensions: ['.js'],
          dts: false,
          watch: true,
          caseSensitive: false,
        }),
      ],
    })
    return server
  }

  async function generatedRoutes() {
    const result = await server!.pluginContainer.load(
      '\0vue-router/auto-routes'
    )
    return typeof result === 'string' ? result : result?.code
  }

  function writePage(path: string) {
    return writeFile(
      join(root, 'src/pages/about.js'),
      `definePage({ path: '${path}' }); export default {}\n`
    )
  }

  it.each([
    ['absolute', () => undefined],
    ['relative', () => ({ cwd: root })],
  ])('updates the routes from %s watcher paths', async (_name, watch) => {
    const { pluginContainer, watcher } = await createTestServer(watch())
    await pluginContainer.buildStart({})
    await vi.waitFor(
      () =>
        expect(Object.values(watcher.getWatched()).flat()).toContain(
          'index.js'
        ),
      { timeout: 5000 }
    )

    await writePage('/first')
    await vi.waitFor(
      async () => expect(await generatedRoutes()).toContain("path: '/first'"),
      { timeout: 5000 }
    )

    await writePage('/second')
    await vi.waitFor(
      async () => {
        const code = await generatedRoutes()
        expect(code).toContain("path: '/second'")
        expect(code).not.toContain("path: '/first'")
      },
      { timeout: 5000 }
    )

    await rm(join(root, 'src/pages/about.js'))
    await vi.waitFor(
      async () =>
        expect(await generatedRoutes()).not.toContain("path: '/second'"),
      { timeout: 5000 }
    )
  })

  it('does not listen for changes when watching is disabled in Vite', async () => {
    const { pluginContainer, watcher } = await createTestServer(null)
    const on = vi.spyOn(watcher, 'on')
    await pluginContainer.buildStart({})
    expect(on).not.toHaveBeenCalled()
  })
})
