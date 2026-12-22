import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import type { FolderWatchEvent, HandlerContext } from './RoutesFolderWatcher'
import {
  RoutesFolderWatcher,
  resolveFolderOptions,
} from './RoutesFolderWatcher'
import type { RoutesFolderOption } from '../options'
import { resolveOptions } from '../options'
import { join, resolve } from 'pathe'

const root = resolve('/project')
const pagesDir = join(root, 'src/pages')

function createWatcher(folder: Partial<RoutesFolderOption> = {}) {
  const serverWatcher = Object.assign(new EventEmitter(), { add: vi.fn() })
  const watcher = new RoutesFolderWatcher(
    resolveFolderOptions(resolveOptions({ root }), {
      src: 'src/pages',
      ...folder,
    }),
    serverWatcher
  )
  return { watcher, serverWatcher }
}

describe('RoutesFolderWatcher', () => {
  it('adds the folder to the server watcher', () => {
    const { serverWatcher } = createWatcher()
    expect(serverWatcher.add).toHaveBeenCalledWith(pagesDir)
  })

  it.each<FolderWatchEvent>(['add', 'change', 'unlink'])(
    'reports %s events of pages',
    event => {
      const { watcher, serverWatcher } = createWatcher()
      const handler = vi.fn<(ctx: HandlerContext) => void>()
      watcher.on(event, handler)

      const filePath = join(pagesDir, 'users/[id].vue')
      serverWatcher.emit(event, filePath)
      expect(handler).toHaveBeenCalledExactlyOnceWith({
        filePath,
        routePath: 'users/[id]',
      })
    }
  )

  it('ignores files that are not pages of the folder', () => {
    const { watcher, serverWatcher } = createWatcher({
      exclude: ['**/ignored/**', join(pagesDir, 'skip.vue')],
    })
    const handler = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', handler)

    serverWatcher.emit('add', join(root, 'src/outside.vue'))
    serverWatcher.emit('add', join(root, 'src/pages-other/index.vue'))
    serverWatcher.emit('add', join(pagesDir, 'notes.txt'))
    serverWatcher.emit('add', join(pagesDir, 'ignored/index.vue'))
    serverWatcher.emit('add', join(pagesDir, 'skip.vue'))
    expect(handler).not.toHaveBeenCalled()
  })

  it('reports files whose names start with two dots', () => {
    const { watcher, serverWatcher } = createWatcher({ filePatterns: '**/.*' })
    const handler = vi.fn<(ctx: HandlerContext) => void>()
    watcher.on('add', handler)

    const filePath = join(pagesDir, '..profile.vue')
    serverWatcher.emit('add', filePath)
    expect(handler).toHaveBeenCalledWith({ filePath, routePath: '..profile' })
  })

  it('raises the listener limit of the server watcher until it closes', () => {
    const { watcher, serverWatcher } = createWatcher()
    const limit = serverWatcher.getMaxListeners()
    for (let i = 0; i <= limit; i++) watcher.on('add', () => {})
    expect(serverWatcher.getMaxListeners()).toBeGreaterThanOrEqual(
      serverWatcher.listenerCount('add')
    )

    watcher.close()
    expect(serverWatcher.listenerCount('add')).toBe(0)
    expect(serverWatcher.getMaxListeners()).toBe(limit)
  })
})
