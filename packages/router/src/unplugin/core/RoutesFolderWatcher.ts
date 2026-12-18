import {
  lstatSync,
  readdirSync,
  realpathSync,
  statSync,
  watch as fsWatch,
  type FSWatcher,
} from 'node:fs'
import picomatch from 'picomatch'
import path, { basename, dirname, isAbsolute, relative, resolve } from 'pathe'
import type {
  FileWatcher,
  ResolvedOptions,
  RoutesFolderOption,
  RoutesFolderOptionResolved,
} from '../options'
import { _OverridableOption } from '../options'
import { diagnostics } from '../diagnostics'
import { appendExtensionListToPattern, asRoutePath } from './utils'

export type FolderWatchEvent = 'add' | 'change' | 'unlink' | 'unlinkDir'

export interface FolderWatcherHandle {
  on(event: FolderWatchEvent, listener: (filePath: string) => void): this
  close(): void
}

function isOutsideRoot(rel: string): boolean {
  return rel === '..' || rel.startsWith('../') || isAbsolute(rel)
}

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException)?.code
  return code === 'ENOENT' || code === 'ENOTDIR'
}

function isDirectory(dir: string): boolean {
  try {
    return statSync(dir).isDirectory()
  } catch {
    return false
  }
}

// TODO: watch recursively on Linux once https://github.com/nodejs/node/issues/66791 is fixed
const watchRecursively = process.platform !== 'linux'

export function createFolderWatcher(
  dir: string,
  isMatch: (relativePath: string) => boolean,
  externalWatcher?: FileWatcher
): FolderWatcherHandle {
  const rootDir = resolve(dir)

  if (externalWatcher && !/(^|\/)node_modules(\/|$)/.test(rootDir)) {
    externalWatcher.add?.(rootDir)
    const cleanups: Array<() => void> = []

    return {
      on(event, listener) {
        if (event === 'unlinkDir') return this
        const wrapped = (rawPath: string) => {
          const normalized = externalWatcher.cwd
            ? resolve(externalWatcher.cwd, rawPath)
            : resolve(rawPath)
          const rel = relative(rootDir, normalized)
          if (!rel || isOutsideRoot(rel)) return
          if (!isMatch(rel)) return
          listener(rel)
        }
        externalWatcher.on(event, wrapped)
        cleanups.push(() => externalWatcher.off(event, wrapped))
        return this
      },
      close() {
        for (const cleanup of cleanups) cleanup()
        cleanups.length = 0
      },
    }
  }

  const listeners = new Map<FolderWatchEvent, Set<(filePath: string) => void>>()
  const knownFiles = new Set<string>()
  const fsWatchers = new Map<string, FSWatcher>()
  let closed = false

  function emit(event: FolderWatchEvent, filePath: string) {
    const handlers = listeners.get(event)
    if (!handlers) return
    for (const handler of handlers) {
      handler(filePath)
    }
  }

  function unwatch(dir?: string) {
    for (const [watchedDir, watcher] of fsWatchers) {
      if (!dir || watchedDir === dir || watchedDir.startsWith(dir + '/')) {
        fsWatchers.delete(watchedDir)
        watcher.close()
      }
    }
  }

  function watch(
    dir: string,
    recursive: boolean,
    onEvent: (filePath: string) => void
  ) {
    if (closed || fsWatchers.has(dir)) return
    let watcher: FSWatcher
    try {
      watcher = fsWatch(dir, { recursive }, (_eventType, filename) => {
        if (fsWatchers.get(dir) !== watcher) return
        const name = filename?.replaceAll('\\', '/')
        onEvent(name ? resolve(dir, name) : dir)
        // a watched directory reports changes to itself under its own name
        if (name === basename(dir)) onEvent(dir)
      })
    } catch (error) {
      if (!isMissing(error)) {
        diagnostics.VUE_ROUTER_B0042({
          dir,
          message: (error as Error).message,
        })
      }
      return
    }
    const recover = () => {
      if (fsWatchers.get(dir) !== watcher) return
      fsWatchers.delete(dir)
      watcher.close()
      onEvent(dir)
    }
    watcher.on('error', recover).on('close', recover)
    fsWatchers.set(dir, watcher)
  }

  function onEvent(filePath: string) {
    const rel = relative(rootDir, filePath)
    if (!isOutsideRoot(rel)) handleChange(rel)
  }

  function collectFiles(dir: string, found: Set<string>, ancestors: string[]) {
    if (!watchRecursively) watch(dir, false, onEvent)
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const entryPath = resolve(dir, entry.name)
      let target: { isFile(): boolean; isDirectory(): boolean } = entry
      if (entry.isSymbolicLink()) {
        try {
          target = statSync(entryPath)
        } catch {
          continue
        }
      }
      if (target.isDirectory()) {
        try {
          const realDir = realpathSync(entryPath)
          if (ancestors.includes(realDir)) continue
          collectFiles(entryPath, found, [...ancestors, realDir])
        } catch (error) {
          if (!isMissing(error)) throw error
        }
      } else if (target.isFile()) {
        const rel = relative(rootDir, entryPath)
        if (!isMatch(rel)) continue
        found.add(rel)
        if (entry.isSymbolicLink()) watchLink(entryPath)
      }
    }
  }

  function watchLink(link: string) {
    watch(link, false, filePath => {
      if (filePath === link) onEvent(link)
    })
  }

  function rewatchLink(filePath: string) {
    const watcher = fsWatchers.get(filePath)
    if (watcher) {
      fsWatchers.delete(filePath)
      watcher.close()
    }
    if (lstatSync(filePath).isSymbolicLink()) watchLink(filePath)
  }

  function unlinkKnownAncestors(rel: string) {
    let idx = rel.indexOf('/')
    while (idx !== -1) {
      const ancestor = rel.slice(0, idx)
      if (knownFiles.delete(ancestor)) {
        emit('unlink', ancestor)
      }
      idx = rel.indexOf('/', idx + 1)
    }
  }

  function realAncestors(rel: string): string[] | undefined {
    const ancestors = [realpathSync(rootDir)]
    let dir = rootDir
    for (const segment of rel ? rel.split('/') : []) {
      dir = resolve(dir, segment)
      const realDir = realpathSync(dir)
      if (ancestors.includes(realDir)) return
      ancestors.push(realDir)
    }
    return ancestors
  }

  function unlinkTree(rel: string) {
    unwatch(resolve(rootDir, rel))
    if (rel && knownFiles.delete(rel)) {
      emit('unlink', rel)
      return
    }
    const prefix = rel ? rel + '/' : ''
    for (const known of knownFiles) {
      if (known.startsWith(prefix)) {
        knownFiles.delete(known)
        emit('unlink', known)
      }
    }
  }

  function handleChange(rel: string, initial = false) {
    if (closed) return
    const fullPath = resolve(rootDir, rel)
    try {
      const stats = statSync(fullPath)
      if (stats.isFile()) {
        unlinkKnownAncestors(rel)
        if (knownFiles.has(rel)) {
          rewatchLink(fullPath)
          emit('change', rel)
          return
        }
        unlinkTree(rel)
        if (!rel) {
          attach()
        } else if (isMatch(rel)) {
          rewatchLink(fullPath)
          knownFiles.add(rel)
          emit('add', rel)
        }
      } else if (stats.isDirectory()) {
        if (rel && knownFiles.delete(rel)) {
          emit('unlink', rel)
        }
        if (!watchRecursively || !rel) unwatch(fullPath)
        if (watchRecursively && !rel) watch(rootDir, true, onEvent)
        const found = new Set<string>()
        const ancestors = realAncestors(rel)
        if (ancestors) collectFiles(fullPath, found, ancestors)
        const prefix = rel ? rel + '/' : ''
        for (const known of knownFiles) {
          if (known.startsWith(prefix) && !found.has(known)) {
            knownFiles.delete(known)
            emit('unlink', known)
          }
        }
        for (const file of found) {
          if (!knownFiles.has(file)) {
            knownFiles.add(file)
            if (!initial) emit('add', file)
          }
        }
      }
    } catch (error) {
      if (closed || !isMissing(error)) return
      unlinkTree(rel)
      if (!rel) attach()
    }
  }

  function attach(initial = false) {
    if (closed) return
    unwatch()
    let watchDir = rootDir
    while (!isDirectory(watchDir)) {
      const parent = dirname(watchDir)
      if (parent === watchDir) return
      watchDir = parent
    }
    if (watchDir === rootDir) {
      handleChange('', initial)
      return
    }
    watch(watchDir, false, filePath => {
      if (!isOutsideRoot(relative(filePath, rootDir))) attach()
    })
    const next = resolve(watchDir, relative(watchDir, rootDir).split('/')[0]!)
    if (isDirectory(next)) attach()
  }

  attach(true)

  return {
    on(event, listener) {
      let set = listeners.get(event)
      if (!set) {
        set = new Set()
        listeners.set(event, set)
      }
      set.add(listener)
      return this
    },
    close() {
      closed = true
      unwatch()
      listeners.clear()
    },
  }
}

export class RoutesFolderWatcher {
  src: string
  path: string | ((filepath: string) => string)
  extensions: string[]
  filePatterns: string[]
  exclude: string[]

  watcher: FolderWatcherHandle

  constructor(
    folderOptions: RoutesFolderOptionResolved,
    externalWatcher?: FileWatcher
  ) {
    this.src = folderOptions.src
    this.path = folderOptions.path
    this.exclude = folderOptions.exclude
    this.extensions = folderOptions.extensions
    // the pattern includes the extensions, so we leverage picomatch check
    this.filePatterns = folderOptions.pattern

    const isMatch = picomatch(this.filePatterns, {
      ignore: this.exclude.map(f =>
        f.startsWith('**') ? f : relative(this.src, f)
      ),
    })

    this.watcher = createFolderWatcher(this.src, isMatch, externalWatcher)
  }

  on(event: FolderWatchEvent, handler: (context: HandlerContext) => void) {
    this.watcher.on(event, (filePath: string) => {
      // ensure consistent absolute path for Windows and Unix
      filePath = resolve(this.src, filePath)

      handler({
        filePath,
        routePath: asRoutePath(
          {
            src: this.src,
            path: this.path,
            extensions: this.extensions,
          },
          filePath
        ),
      })
    })
    return this
  }

  close() {
    return this.watcher.close()
  }
}

export interface HandlerContext {
  // resolved path
  filePath: string
  // routePath
  routePath: string
}

export function resolveFolderOptions(
  globalOptions: ResolvedOptions,
  folderOptions: RoutesFolderOption
): RoutesFolderOptionResolved {
  const extensions = overrideOption(
    globalOptions.extensions,
    folderOptions.extensions
  )
  const filePatterns = overrideOption(
    globalOptions.filePatterns,
    folderOptions.filePatterns
  )

  return {
    src: path.resolve(globalOptions.root, folderOptions.src),
    pattern: appendExtensionListToPattern(
      filePatterns,
      // also override the extensions if the folder has a custom extensions
      extensions
    ),
    path: folderOptions.path || '',
    extensions,
    filePatterns,
    exclude: overrideOption(globalOptions.exclude, folderOptions.exclude).map(
      p => (p.startsWith('**') ? p : resolve(p))
    ),
  }
}

function overrideOption(
  existing: string[] | string,
  newValue: undefined | string[] | string | ((existing: string[]) => string[])
): string[] {
  const asArray = typeof existing === 'string' ? [existing] : existing
  // allow extending when a function is passed
  if (typeof newValue === 'function') {
    return newValue(asArray)
  }
  // override if passed
  if (typeof newValue !== 'undefined') {
    return typeof newValue === 'string' ? [newValue] : newValue
  }
  // fallback to existing
  return asArray
}
