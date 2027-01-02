import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'pathe'
import {
  build,
  createServer,
  type Rolldown,
  type ServerOptions,
  type ViteDevServer,
} from 'vite'
import type { Options } from './options'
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

  // atomic: chokidar can drop the event of the content after a truncate
  async function writePage(path: string) {
    const tempFile = join(root, 'about.tmp')
    await writeFile(
      tempFile,
      `definePage({ path: '${path}' }); export default {}\n`
    )
    await rename(tempFile, join(root, 'src/pages/about.js'))
  }

  it.each([
    ['absolute', () => undefined],
    ['relative', () => ({ cwd: root })],
  ])('updates the routes from %s watcher paths', async (_name, watch) => {
    const { pluginContainer, watcher } = await createTestServer(watch())
    await pluginContainer.buildStart({})
    // `getWatched()` lists files before the OS reports their changes
    let isLive = false
    watcher.on('all', (_event, path) => {
      isLive ||= path.endsWith('probe.tmp')
    })
    await vi.waitFor(
      async () => {
        await writeFile(join(root, 'src/pages/probe.tmp'), `${Date.now()}`)
        expect(isLive).toBe(true)
      },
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

  describe('project root', () => {
    async function writeProjectFile(path: string, content: string) {
      const filePath = join(root, path)
      await mkdir(dirname(filePath), { recursive: true })
      await writeFile(filePath, content)
    }

    async function buildRoutes(viteRoot: string, options: Options) {
      const { output } = (await build({
        root: viteRoot,
        configFile: false,
        logLevel: 'silent',
        build: {
          write: false,
          minify: false,
          rolldownOptions: {
            input: 'vue-router/auto-routes',
            preserveEntrySignatures: 'strict',
          },
        },
        plugins: [
          VueRouter({
            extensions: ['.js'],
            dts: 'typed-router.d.ts',
            caseSensitive: false,
            ...options,
          }),
        ],
      })) as Rolldown.RolldownOutput
      return output
        .map(file => (file.type === 'chunk' ? file.code : ''))
        .join('\n')
    }

    function readDts() {
      return readFile(join(root, 'typed-router.d.ts'), 'utf8')
    }

    it('resolves paths from the Vite root by default', async () => {
      await writeProjectFile(
        'src/loaders/data.js',
        'export const useData = () => {}\n'
      )
      await writeProjectFile(
        'src/pages/about.js',
        `import { useData } from '/src/loaders/data.js'
definePage({ path: '/about-us' })
export default { useData }
`
      )

      const code = await buildRoutes(root, {
        experimental: { autoExportsDataLoaders: 'src/loaders/*' },
      })

      expect(code).toContain('/about-us')
      // both transforms apply to the pages
      expect(code).not.toContain('definePage(')
      expect(code).toContain('__loaders = [useData]')
      expect(await readDts()).toContain("'src/pages/about.js'")
    })

    it('prefers the `root` option over the Vite root', async () => {
      await writeProjectFile('app/src/pages/other.js', 'export default {}\n')

      await buildRoutes(join(root, 'app'), { root })

      const dts = await readDts()
      expect(dts).toContain("'src/pages/index.js'")
      expect(dts).not.toContain('other')
    })
  })
})
