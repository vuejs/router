import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve as resolveNodePath } from 'node:path'
import { join } from 'pathe'
import { build, createServer } from 'vite'
import { watch } from 'node:fs'
import type * as Fs from 'node:fs'
import VueRouter from './vite'

vi.mock('node:fs', async importOriginal => {
  const fs = await importOriginal<typeof Fs>()
  return { ...fs, watch: vi.fn(fs.watch) }
})

describe('vite plugin', () => {
  let root: string

  beforeEach(async () => {
    vi.mocked(watch).mockClear()
    root = await realpath(await mkdtemp(join(tmpdir(), 'vue-router-vite-')))
    await mkdir(join(root, 'src/pages'), { recursive: true })
    await writeFile(join(root, 'src/pages/index.js'), 'export default {}\n')
    await writeFile(
      join(root, 'src/main.js'),
      `import { routes } from 'vue-router/auto-routes'\nconsole.log(routes)\n`
    )
    await writeFile(
      join(root, 'index.html'),
      '<script type="module" src="/src/main.js"></script>\n'
    )
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('does not watch files during a build', async () => {
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { write: false },
      plugins: [
        VueRouter({ root, extensions: ['.js'], dts: false, watch: true }),
      ],
    })

    expect(watch).not.toHaveBeenCalled()
  })

  it('reuses Vite server.watcher in dev server without spawning fs.watch', async () => {
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      server: { port: 0 },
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
    try {
      const addSpy = vi.spyOn(server.watcher, 'add')
      const onSpy = vi.spyOn(server.watcher, 'on')
      vi.mocked(watch).mockClear()
      await server.pluginContainer.buildStart({})
      expect(watch).not.toHaveBeenCalled()
      expect(addSpy).toHaveBeenCalledWith(join(root, 'src/pages'))
      expect(onSpy).toHaveBeenCalledWith('add', expect.any(Function))
      expect(onSpy).toHaveBeenCalledWith('change', expect.any(Function))
      expect(onSpy).toHaveBeenCalledWith('unlink', expect.any(Function))

      await vi.waitFor(
        () => {
          expect(
            server.watcher.getWatched()[resolveNodePath(root, 'src/pages')]
          ).toContain('index.js')
        },
        { timeout: 5000 }
      )

      async function generatedRoutes() {
        const result = await server.pluginContainer.load(
          '\0vue-router/auto-routes'
        )
        return typeof result === 'string' ? result : result?.code
      }

      const page = join(root, 'src/pages/about.js')
      await writeFile(
        page,
        "definePage({ path: '/first' }); export default {}\n"
      )
      await vi.waitFor(
        async () => {
          expect(await generatedRoutes()).toContain("path: '/first'")
        },
        { timeout: 5000 }
      )

      await writeFile(
        page,
        "definePage({ path: '/second' }); export default {}\n"
      )
      await vi.waitFor(
        async () => {
          const code = await generatedRoutes()
          expect(code).toContain("path: '/second'")
          expect(code).not.toContain("path: '/first'")
        },
        { timeout: 5000 }
      )

      await rm(page)
      await vi.waitFor(
        async () => {
          expect(await generatedRoutes()).not.toContain("path: '/second'")
        },
        { timeout: 5000 }
      )
    } finally {
      await server.close()
    }
  })

  it('falls back to native fs.watch when Vite server.watch is null', async () => {
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      server: { port: 0, watch: null },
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
    try {
      vi.mocked(watch).mockClear()
      await server.pluginContainer.buildStart({})
      expect(watch).toHaveBeenCalled()

      const page = join(root, 'src/pages/extra.js')
      await writeFile(
        page,
        "definePage({ path: '/extra' }); export default {}\n"
      )
      await vi.waitFor(
        async () => {
          const result = await server.pluginContainer.load(
            '\0vue-router/auto-routes'
          )
          const code = typeof result === 'string' ? result : result?.code
          expect(code).toContain("path: '/extra'")
        },
        { timeout: 5000 }
      )
    } finally {
      await server.close()
    }
  })
})
