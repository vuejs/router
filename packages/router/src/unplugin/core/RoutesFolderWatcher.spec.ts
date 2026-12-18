import {
  describe,
  expect,
  it,
  vi,
  beforeAll,
  type Mock,
  afterAll,
} from 'vitest'
import type { HandlerContext } from './RoutesFolderWatcher'
import {
  RoutesFolderWatcher,
  resolveFolderOptions,
} from './RoutesFolderWatcher'
import type { FileWatcher, RoutesFolderOption } from '../options'
import { resolveOptions } from '../options'
import pathe from 'pathe'
import fs from 'node:fs/promises'
import { readFileSync, renameSync, watch, writeFileSync } from 'node:fs'
import type * as Fs from 'node:fs'
import { tmpdir } from 'node:os'
import { mockWarn } from '../../tests/vitest-mock-warn'

vi.mock('node:fs', async importOriginal => {
  const fs = await importOriginal<typeof Fs>()
  return { ...fs, watch: vi.fn(fs.watch) }
})

const FIXTURES_ROOT = pathe.resolve(
  pathe.join(tmpdir(), 'vue-router-' + Date.now())
)

const TEST_TIMEOUT = 4000

describe('RoutesFolderWatcher', () => {
  beforeAll(async () => {
    await fs.mkdir(FIXTURES_ROOT, { recursive: true })
  })

  // keep track of all watchers to close them after the tests
  let watcherList: RoutesFolderWatcher[] = []
  let testId = 0
  async function createWatcher(
    routesFolderOptions: RoutesFolderOption,
    externalWatcher?: FileWatcher
  ) {
    const rootDir = pathe.join(FIXTURES_ROOT, `test-${testId++}`)
    const srcDir = pathe.join(rootDir, routesFolderOptions.src)
    const options = resolveFolderOptions(
      resolveOptions({ root: rootDir, watch: false }),
      routesFolderOptions
    )

    await fs.mkdir(srcDir, { recursive: true })

    const watcher = new RoutesFolderWatcher(options, externalWatcher)
    watcherList.push(watcher)

    return { watcher, options, rootDir, srcDir }
  }

  afterAll(async () => {
    await Promise.all(watcherList.map(watcher => watcher.close()))
    watcherList = []
    await fs.rm(FIXTURES_ROOT, { recursive: true, force: true })
  })

  function waitForSpy(...spies: Mock[]) {
    if (spies.length < 1) {
      throw new Error('No spies provided')
    }

    return new Promise<void>((resolve, reject) => {
      const checkInterval = setInterval(() => {
        if (spies.every(spy => spy.mock.calls.length > 0)) {
          clearInterval(checkInterval)
          clearTimeout(checkTimeout)
          resolve()
        }
      }, 20)
      const checkTimeout = setTimeout(() => {
        clearInterval(checkInterval)
        clearTimeout(checkTimeout)
        reject(new Error('Spy was not called'))
      }, TEST_TIMEOUT)
    })
  }

  it('triggers when new pages are added, changed, and removed', async () => {
    const { watcher, srcDir } = await createWatcher({ src: 'src/pages' })

    const add = vi.fn<(ctx: HandlerContext) => void>()
    const change = vi.fn<(ctx: HandlerContext) => void>()
    const unlink = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', add)
    watcher.on('change', change)
    watcher.on('unlink', unlink)

    expect(add).toHaveBeenCalledTimes(0)

    const filePath = pathe.join(srcDir, 'a.vue')
    await fs.writeFile(filePath, '<template>1</template>', 'utf-8')
    await waitForSpy(add)
    expect(add).toHaveBeenCalledWith({ filePath, routePath: 'a' })

    const barrier = vi.fn()
    watcher.on('add', ctx => {
      if (ctx.routePath === 'barrier') barrier()
    })
    await fs.writeFile(pathe.join(srcDir, 'barrier.vue'), '', 'utf-8')
    await waitForSpy(barrier)
    change.mockClear()

    await fs.writeFile(filePath, '<template>2</template>', 'utf-8')
    await waitForSpy(change)
    expect(change).toHaveBeenCalledWith({ filePath, routePath: 'a' })

    await fs.unlink(filePath)
    await waitForSpy(unlink)
    expect(unlink).toHaveBeenCalledWith({ filePath, routePath: 'a' })
  })

  it('ignores excluded files and non-matching extensions', async () => {
    const { watcher, srcDir } = await createWatcher({
      src: 'src/pages',
      exclude: ['**/ignored/**'],
    })

    const add = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', add)

    await fs.mkdir(pathe.join(srcDir, 'ignored'), { recursive: true })
    await fs.writeFile(pathe.join(srcDir, 'ignored/skip.vue'), '', 'utf-8')
    await fs.writeFile(pathe.join(srcDir, 'notes.txt'), '', 'utf-8')
    await fs.writeFile(pathe.join(srcDir, 'valid.vue'), '', 'utf-8')

    await waitForSpy(add)
    expect(add).toHaveBeenCalledTimes(1)
    expect(add).toHaveBeenCalledWith({
      filePath: pathe.join(srcDir, 'valid.vue'),
      routePath: 'valid',
    })
  })

  it('delegates to an external watcher and detaches listeners on close', async () => {
    const listeners = new Map<string, Set<(filePath: string) => void>>()
    const externalWatcher: FileWatcher = {
      add: vi.fn(),
      on: vi.fn((event, listener) => {
        if (!listeners.has(event)) listeners.set(event, new Set())
        listeners.get(event)!.add(listener)
      }),
      off: vi.fn((event, listener) => {
        listeners.get(event)?.delete(listener)
      }),
    }

    const { watcher, srcDir } = await createWatcher(
      { src: 'src/pages' },
      externalWatcher
    )

    expect(externalWatcher.add).toHaveBeenCalledWith(srcDir)

    const add = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', add)

    for (const fn of listeners.get('add') ?? []) {
      fn(pathe.join(srcDir, '../outside.vue'))
      fn(pathe.join(srcDir, 'about.vue'))
    }
    expect(add).toHaveBeenCalledTimes(1)
    expect(add).toHaveBeenCalledWith({
      filePath: pathe.join(srcDir, 'about.vue'),
      routePath: 'about',
    })

    watcher.close()
    expect(externalWatcher.off).toHaveBeenCalledTimes(1)
    expect(listeners.get('add')?.size).toBe(0)
  })

  it('resolves relative external watcher paths against watcher cwd', async () => {
    const listeners = new Map<string, Set<(filePath: string) => void>>()
    const rootDir = pathe.join(FIXTURES_ROOT, `test-ext-cwd-${testId++}`)
    const srcDir = pathe.join(rootDir, 'src/pages')
    await fs.mkdir(srcDir, { recursive: true })

    const externalWatcher: FileWatcher = {
      cwd: rootDir,
      add: vi.fn(),
      on: vi.fn((event, listener) => {
        if (!listeners.has(event)) listeners.set(event, new Set())
        listeners.get(event)!.add(listener)
      }),
      off: vi.fn((event, listener) => {
        listeners.get(event)?.delete(listener)
      }),
    }

    const options = resolveFolderOptions(
      resolveOptions({ root: rootDir, watch: false }),
      { src: 'src/pages' }
    )
    const watcher = new RoutesFolderWatcher(options, externalWatcher)
    watcherList.push(watcher)

    const add = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', add)

    for (const fn of listeners.get('add') ?? []) {
      fn('src/pages/relative.vue')
    }
    expect(add).toHaveBeenCalledTimes(1)
    expect(add).toHaveBeenCalledWith({
      filePath: pathe.join(srcDir, 'relative.vue'),
      routePath: 'relative',
    })
  })

  it('observes files when the watched directory is created after startup', async () => {
    const rootDir = pathe.join(FIXTURES_ROOT, `test-missing-${testId++}`)
    const srcDir = pathe.join(rootDir, 'src/pages')
    await fs.mkdir(rootDir, { recursive: true })

    const options = resolveFolderOptions(
      resolveOptions({ root: rootDir, watch: false }),
      { src: 'src/pages' }
    )
    const watcher = new RoutesFolderWatcher(options)
    watcherList.push(watcher)

    const add = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', add)

    await fs.mkdir(srcDir, { recursive: true })
    const filePath = pathe.join(srcDir, 'index.vue')
    await fs.writeFile(filePath, '<template>Home</template>', 'utf-8')

    await waitForSpy(add)
    expect(add).toHaveBeenCalledWith({ filePath, routePath: 'index' })
  })

  it.skipIf(process.platform === 'win32')(
    'emits unlink for an initially present page symlink',
    async () => {
      const rootDir = pathe.join(FIXTURES_ROOT, `test-symlink-${testId++}`)
      const srcDir = pathe.join(rootDir, 'src/pages')
      await fs.mkdir(srcDir, { recursive: true })
      const target = pathe.join(rootDir, 'shared.vue')
      await fs.writeFile(target, '<template>Shared</template>', 'utf-8')
      const link = pathe.join(srcDir, 'shared.vue')
      await fs.symlink(target, link)

      const options = resolveFolderOptions(
        resolveOptions({ root: rootDir, watch: false }),
        { src: 'src/pages' }
      )
      const watcher = new RoutesFolderWatcher(options)
      watcherList.push(watcher)

      const unlink = vi.fn<(ctx: HandlerContext) => void>()
      watcher.on('unlink', unlink)

      await fs.unlink(link)
      await waitForSpy(unlink)
      expect(unlink).toHaveBeenCalledWith({
        filePath: link,
        routePath: 'shared',
      })
    }
  )

  it.skipIf(process.platform === 'win32')(
    'emits change when the target of a page symlink is edited',
    async () => {
      const { watcher, rootDir, srcDir } = await createWatcher({
        src: 'src/pages',
      })
      const target = pathe.join(rootDir, 'shared.vue')
      await fs.writeFile(target, '<template>1</template>', 'utf-8')
      const link = pathe.join(srcDir, 'shared.vue')
      const added = vi.fn()
      const changed = vi.fn()
      watcher.on('add', ctx => {
        if (ctx.filePath === link) added(ctx)
      })
      watcher.on('change', ctx => {
        if (ctx.filePath === link) changed(ctx)
      })

      await fs.symlink(target, link)
      await waitForSpy(added)

      await fs.writeFile(target, '<template>2</template>', 'utf-8')
      await waitForSpy(changed)
      expect(changed).toHaveBeenCalledWith({
        filePath: link,
        routePath: 'shared',
      })
    }
  )

  it.skipIf(process.platform === 'win32')(
    'keeps watching the target of a page symlink after it is replaced',
    async () => {
      const { watcher, rootDir, srcDir } = await createWatcher({
        src: 'src/pages',
      })
      const target = pathe.join(rootDir, 'shared.vue')
      const staged = pathe.join(rootDir, 'shared.vue.tmp')
      await fs.writeFile(target, '<template>1</template>', 'utf-8')
      const link = pathe.join(srcDir, 'shared.vue')
      const added = vi.fn()
      const changes: string[] = []
      watcher.on('add', ctx => {
        if (ctx.filePath === link) added(ctx)
      })
      watcher.on('change', ctx => {
        if (ctx.filePath === link) {
          changes.push(readFileSync(target, 'utf-8'))
        }
      })

      await fs.symlink(target, link)
      await waitForSpy(added)

      await fs.writeFile(staged, '<template>2</template>', 'utf-8')
      await fs.rename(staged, target)
      await vi.waitFor(() =>
        expect(changes).toContain('<template>2</template>')
      )

      await fs.writeFile(target, '<template>3</template>', 'utf-8')
      await vi.waitFor(() =>
        expect(changes).toContain('<template>3</template>')
      )
    }
  )

  it.skipIf(process.platform === 'win32')(
    'follows a page symlink pointed at a new target',
    async () => {
      const { watcher, rootDir, srcDir } = await createWatcher({
        src: 'src/pages',
      })
      const first = pathe.join(rootDir, 'first.vue')
      const second = pathe.join(rootDir, 'second.vue')
      await fs.writeFile(first, '<template>1</template>', 'utf-8')
      await fs.writeFile(second, '<template>2</template>', 'utf-8')
      const link = pathe.join(srcDir, 'page.vue')
      const staged = pathe.join(srcDir, 'page.tmp')
      const added = vi.fn()
      const changes: string[] = []
      watcher.on('add', ctx => {
        if (ctx.filePath === link) added(ctx)
      })
      watcher.on('change', ctx => {
        if (ctx.filePath === link) changes.push(readFileSync(link, 'utf-8'))
      })

      await fs.symlink(first, link)
      await waitForSpy(added)

      await fs.symlink(second, staged)
      await fs.rename(staged, link)
      await vi.waitFor(() =>
        expect(changes).toContain('<template>2</template>')
      )

      await fs.writeFile(second, '<template>3</template>', 'utf-8')
      await vi.waitFor(() =>
        expect(changes).toContain('<template>3</template>')
      )
    }
  )

  it('reports all existing nested pages when their directory is removed', async () => {
    const rootDir = pathe.join(FIXTURES_ROOT, `test-subtree-${testId++}`)
    const srcDir = pathe.join(rootDir, 'src/pages')
    const subtree = pathe.join(srcDir, 'users')
    await fs.mkdir(pathe.join(subtree, 'nested'), { recursive: true })
    const first = pathe.join(subtree, 'index.vue')
    const second = pathe.join(subtree, 'nested/detail.vue')
    await fs.writeFile(first, '<template>Users</template>', 'utf-8')
    await fs.writeFile(second, '<template>Detail</template>', 'utf-8')

    const options = resolveFolderOptions(
      resolveOptions({ root: rootDir, watch: false }),
      { src: 'src/pages' }
    )
    const watcher = new RoutesFolderWatcher(options)
    watcherList.push(watcher)

    const unlinkFirst = vi.fn<(ctx: HandlerContext) => void>()
    const unlinkSecond = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('unlink', ctx => {
      if (ctx.filePath === first) unlinkFirst(ctx)
      if (ctx.filePath === second) unlinkSecond(ctx)
    })

    await fs.rm(subtree, { recursive: true })
    await waitForSpy(unlinkFirst, unlinkSecond)
    expect(unlinkFirst).toHaveBeenCalledWith({
      filePath: first,
      routePath: 'users/index',
    })
    expect(unlinkSecond).toHaveBeenCalledWith({
      filePath: second,
      routePath: 'users/nested/detail',
    })
  })

  it('falls back to native watching for routes folders inside node_modules', async () => {
    const rootDir = pathe.join(FIXTURES_ROOT, `test-pkg-${testId++}`)
    const srcDir = pathe.join(rootDir, 'node_modules/routing-layer/pages')
    await fs.mkdir(srcDir, { recursive: true })

    const externalWatcher: FileWatcher = {
      add: vi.fn(),
      on: vi.fn(),
      off: vi.fn(),
    }

    const options = resolveFolderOptions(
      resolveOptions({ root: rootDir, watch: false }),
      { src: 'node_modules/routing-layer/pages' }
    )
    const watcher = new RoutesFolderWatcher(options, externalWatcher)
    watcherList.push(watcher)

    expect(externalWatcher.add).not.toHaveBeenCalled()
    expect(externalWatcher.on).not.toHaveBeenCalled()

    const add = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', add)

    const filePath = pathe.join(srcDir, 'new.vue')
    await fs.writeFile(filePath, '<template>New</template>', 'utf-8')
    await waitForSpy(add)
    expect(add).toHaveBeenCalledWith({ filePath, routePath: 'new' })
  })

  it('watches files whose names start with two dots', async () => {
    const { watcher, srcDir } = await createWatcher({
      src: 'src/pages',
      filePatterns: ['**/.*'],
    })

    const add = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', add)

    const filePath = pathe.join(srcDir, '..profile.vue')
    await fs.writeFile(filePath, '<template>Profile</template>', 'utf-8')
    await waitForSpy(add)
    expect(add).toHaveBeenCalledWith({ filePath, routePath: '..profile' })
  })

  it('resumes watching after the watched root directory is removed and recreated', async () => {
    const { watcher, srcDir } = await createWatcher({ src: 'src/pages' })

    const add = vi.fn<(ctx: HandlerContext) => void>()
    const unlink = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', add)
    watcher.on('unlink', unlink)

    const first = pathe.join(srcDir, 'first.vue')
    await fs.writeFile(first, '<template>1</template>', 'utf-8')
    await waitForSpy(add)

    await fs.rm(srcDir, { recursive: true })
    await waitForSpy(unlink)

    await fs.mkdir(srcDir, { recursive: true })
    const second = pathe.join(srcDir, 'second.vue')
    const addSecond = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', ctx => {
      if (ctx.filePath === second) addSecond(ctx)
    })
    await fs.writeFile(second, '<template>2</template>', 'utf-8')
    await waitForSpy(addSecond)
    expect(addSecond).toHaveBeenCalledWith({
      filePath: second,
      routePath: 'second',
    })
  })

  it('keeps watching when the watched root directory is replaced by a renamed directory', async () => {
    const { watcher, rootDir, srcDir } = await createWatcher({
      src: 'src/pages',
    })
    const oldFile = pathe.join(srcDir, 'old.vue')
    const newFile = pathe.join(srcDir, 'new.vue')
    const unlinked = vi.fn()
    const addedOld = vi.fn()
    const added = vi.fn()
    watcher.on('unlink', ctx => {
      if (ctx.filePath === oldFile) unlinked(ctx)
    })
    watcher.on('add', ctx => {
      if (ctx.filePath === oldFile) addedOld(ctx)
      if (ctx.filePath === newFile) added(ctx)
    })

    await fs.writeFile(oldFile, '<template>Old</template>', 'utf-8')
    await waitForSpy(addedOld)
    const replacement = pathe.join(rootDir, 'replacement')
    await fs.mkdir(replacement)

    await fs.rename(srcDir, pathe.join(rootDir, 'old-pages'))
    await fs.rename(replacement, srcDir)
    await waitForSpy(unlinked)

    await fs.writeFile(newFile, '<template>New</template>', 'utf-8')
    await waitForSpy(added)
  })

  it('resumes watching after the watched root directory is replaced by a file', async () => {
    const { watcher, srcDir } = await createWatcher({ src: 'src/pages' })
    const first = pathe.join(srcDir, 'first.vue')
    const second = pathe.join(srcDir, 'second.vue')
    const addFirst = vi.fn()
    const unlinkFirst = vi.fn()
    const addSecond = vi.fn()
    watcher.on('add', ctx => {
      if (ctx.filePath === first) addFirst(ctx)
      if (ctx.filePath === second) addSecond(ctx)
    })
    watcher.on('unlink', ctx => {
      if (ctx.filePath === first) unlinkFirst(ctx)
    })

    await fs.writeFile(first, '<template>1</template>', 'utf-8')
    await waitForSpy(addFirst)

    renameSync(srcDir, `${srcDir}-old`)
    writeFileSync(srcDir, '', 'utf-8')
    await waitForSpy(unlinkFirst)

    await fs.rm(srcDir)
    await fs.mkdir(srcDir)
    await fs.writeFile(second, '<template>2</template>', 'utf-8')
    await waitForSpy(addSecond)
  })

  it('keeps watching a subdirectory replaced by a renamed directory', async () => {
    const rootDir = pathe.join(FIXTURES_ROOT, `test-swap-${testId++}`)
    const srcDir = pathe.join(rootDir, 'src/pages')
    const subDir = pathe.join(srcDir, 'sub')
    const replacementDir = pathe.join(rootDir, 'replacement')
    const newFile = pathe.join(subDir, 'new.vue')
    await fs.mkdir(subDir, { recursive: true })
    await fs.mkdir(replacementDir, { recursive: true })
    const oldFile = pathe.join(subDir, 'old.vue')
    await fs.writeFile(oldFile, '<template>Old</template>', 'utf-8')
    await fs.writeFile(
      pathe.join(replacementDir, 'fresh.vue'),
      '<template>Fresh</template>',
      'utf-8'
    )

    const options = resolveFolderOptions(
      resolveOptions({ root: rootDir, watch: false }),
      { src: 'src/pages' }
    )
    const watcher = new RoutesFolderWatcher(options)
    watcherList.push(watcher)

    const unlinked = vi.fn<(ctx: HandlerContext) => void>()
    const added = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('unlink', ctx => {
      if (ctx.filePath === oldFile) unlinked(ctx)
    })
    const addedNew = vi.fn()
    watcher.on('add', ctx => {
      if (ctx.filePath === pathe.join(subDir, 'fresh.vue')) added(ctx)
      if (ctx.filePath === newFile) addedNew(ctx)
    })

    await fs.rename(subDir, pathe.join(rootDir, 'old-sub'))
    await fs.rename(replacementDir, subDir)
    await waitForSpy(unlinked, added)
    expect(unlinked).toHaveBeenCalledWith({
      filePath: oldFile,
      routePath: 'sub/old',
    })
    expect(added).toHaveBeenCalledWith({
      filePath: pathe.join(subDir, 'fresh.vue'),
      routePath: 'sub/fresh',
    })

    await fs.writeFile(newFile, '<template>New</template>', 'utf-8')
    await waitForSpy(addedNew)
  })

  it('keeps watching when a subdirectory is replaced by a file', async () => {
    const rootDir = pathe.join(FIXTURES_ROOT, `test-dir-file-${testId++}`)
    const srcDir = pathe.join(rootDir, 'src/pages')
    const subDir = pathe.join(srcDir, 'sub')
    await fs.mkdir(subDir, { recursive: true })
    const oldFile = pathe.join(subDir, 'old.vue')
    await fs.writeFile(oldFile, '<template>Old</template>', 'utf-8')

    const options = resolveFolderOptions(
      resolveOptions({ root: rootDir, watch: false }),
      { src: 'src/pages' }
    )
    const watcher = new RoutesFolderWatcher(options)
    watcherList.push(watcher)

    const unlinked = vi.fn()
    const added = vi.fn()
    const after = pathe.join(srcDir, 'after.vue')
    watcher.on('unlink', ctx => {
      if (ctx.filePath === oldFile) unlinked(ctx)
    })
    watcher.on('add', ctx => {
      if (ctx.filePath === after) added(ctx)
    })

    await fs.rename(subDir, pathe.join(rootDir, 'old-sub'))
    await fs.writeFile(subDir, '', 'utf-8')
    await waitForSpy(unlinked)

    await fs.writeFile(after, '<template>After</template>', 'utf-8')
    await waitForSpy(added)
  })

  it.skipIf(process.platform === 'win32')(
    'reports pages inside symlinked directories of a moved directory',
    async () => {
      const rootDir = pathe.join(FIXTURES_ROOT, `test-dirlink-${testId++}`)
      const srcDir = pathe.join(rootDir, 'src/pages')
      const staging = pathe.join(rootDir, 'staging')
      const shared = pathe.join(rootDir, 'shared')
      await fs.mkdir(srcDir, { recursive: true })
      await fs.mkdir(staging, { recursive: true })
      await fs.mkdir(shared, { recursive: true })
      await fs.writeFile(pathe.join(srcDir, 'index.vue'), '', 'utf-8')
      await fs.writeFile(
        pathe.join(shared, 'a.vue'),
        '<template>A</template>',
        'utf-8'
      )
      await fs.symlink(shared, pathe.join(staging, 'link'))
      await fs.symlink('.', pathe.join(staging, 'loop'))
      await fs.symlink('..', pathe.join(staging, 'parent'))

      const options = resolveFolderOptions(
        resolveOptions({ root: rootDir, watch: false }),
        { src: 'src/pages' }
      )
      const watcher = new RoutesFolderWatcher(options)
      watcherList.push(watcher)

      const added: string[] = []
      const linkedAdded = vi.fn()
      watcher.on('add', ctx => {
        added.push(ctx.routePath)
        if (ctx.routePath === 'moved/link/a') linkedAdded(ctx)
      })

      await fs.rename(staging, pathe.join(srcDir, 'moved'))
      await waitForSpy(linkedAdded)
      expect(added).toEqual(['moved/link/a'])
    }
  )

  it.skipIf(process.platform === 'win32')(
    'ignores dangling symlinks in moved directories',
    async () => {
      const rootDir = pathe.join(FIXTURES_ROOT, `test-dangling-${testId++}`)
      const srcDir = pathe.join(rootDir, 'src/pages')
      const staging = pathe.join(rootDir, 'staging')
      await fs.mkdir(srcDir, { recursive: true })
      await fs.mkdir(staging, { recursive: true })
      await fs.symlink(
        pathe.join(rootDir, 'does-not-exist.vue'),
        pathe.join(staging, 'broken.vue')
      )
      await fs.writeFile(
        pathe.join(staging, 'good.vue'),
        '<template>Good</template>',
        'utf-8'
      )

      const options = resolveFolderOptions(
        resolveOptions({ root: rootDir, watch: false }),
        { src: 'src/pages' }
      )
      const watcher = new RoutesFolderWatcher(options)
      watcherList.push(watcher)

      const added: string[] = []
      const goodAdded = vi.fn()
      watcher.on('add', ctx => {
        added.push(ctx.filePath)
        if (ctx.filePath.endsWith('good.vue')) goodAdded(ctx)
      })

      await fs.rename(staging, pathe.join(srcDir, 'moved'))
      await waitForSpy(goodAdded)
      expect(added).toEqual([pathe.join(srcDir, 'moved/good.vue')])
    }
  )

  it('emits unlink when a file path is replaced by a directory', async () => {
    const { watcher, srcDir } = await createWatcher({ src: 'src/pages' })

    const addFile = vi.fn()
    const unlinkFile = vi.fn()
    const addChild = vi.fn()
    const filePath = pathe.join(srcDir, 'a.vue')
    const childPath = pathe.join(filePath, 'b.vue')

    watcher.on('add', ctx => {
      if (ctx.filePath === filePath) addFile(ctx)
      if (ctx.filePath === childPath) addChild(ctx)
    })
    watcher.on('unlink', ctx => {
      if (ctx.filePath === filePath) unlinkFile(ctx)
    })

    await fs.writeFile(filePath, '<template>A</template>', 'utf-8')
    await waitForSpy(addFile)

    await fs.unlink(filePath)
    await fs.mkdir(filePath)
    await fs.writeFile(childPath, '<template>B</template>', 'utf-8')

    await waitForSpy(unlinkFile, addChild)
    expect(unlinkFile).toHaveBeenCalledWith({ filePath, routePath: 'a' })
    expect(addChild).toHaveBeenCalledWith({
      filePath: childPath,
      routePath: 'a.vue/b',
    })
  })

  describe('watch failures', () => {
    mockWarn()

    it('warns when the folder cannot be watched', async () => {
      vi.mocked(watch).mockImplementationOnce(() => {
        throw Object.assign(new Error('ENOSPC: watcher limit reached'), {
          code: 'ENOSPC',
        })
      })
      await createWatcher({ src: 'src/pages' })
      expect('VUE_ROUTER_B0042').toHaveBeenWarned()
    })
  })
})
