import {
  readdirSync,
  statSync,
  watch as fsWatch,
  type FSWatcher,
} from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import picomatch from 'picomatch'
import path, { isAbsolute, relative, resolve } from 'pathe'
import type {
  FileWatcher,
  ResolvedOptions,
  RoutesFolderOption,
  RoutesFolderOptionResolved,
} from '../options'
import { _OverridableOption } from '../options'
import { appendExtensionListToPattern, asRoutePath } from './utils'

export type FolderWatchEvent = 'add' | 'change' | 'unlink' | 'unlinkDir'

export interface FolderWatcherHandle {
  on(event: FolderWatchEvent, listener: (filePath: string) => void): this
  close(): void
}

function isOutsideRoot(rel: string): boolean {
  return rel === '..' || rel.startsWith('../') || isAbsolute(rel)
}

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
  let closed = false
  let fsWatcher: FSWatcher | undefined
  let currentWatchRoot: string | undefined
  let pending: Promise<void> = Promise.resolve()

  function emit(event: FolderWatchEvent, filePath: string) {
    const handlers = listeners.get(event)
    if (!handlers) return
    for (const handler of handlers) {
      handler(filePath)
    }
  }

  function isRegularFileSync(filePath: string): boolean {
    try {
      return statSync(filePath).isFile()
    } catch {
      return false
    }
  }

  async function isRegularFile(filePath: string): Promise<boolean> {
    try {
      return (await stat(filePath)).isFile()
    } catch {
      return false
    }
  }

  try {
    for (const entry of readdirSync(rootDir, {
      recursive: true,
      withFileTypes: true,
    })) {
      const entryPath = resolve(entry.parentPath, entry.name)
      if (
        !entry.isFile() &&
        (!entry.isSymbolicLink() || !isRegularFileSync(entryPath))
      ) {
        continue
      }
      const rel = relative(rootDir, entryPath)
      if (isMatch(rel)) {
        knownFiles.add(rel)
      }
    }
  } catch {}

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

  async function handleChange(rel: string) {
    if (closed) return
    const fullPath = resolve(rootDir, rel)
    try {
      const stats = await stat(fullPath)
      if (closed) return
      if (stats.isFile()) {
        unlinkKnownAncestors(rel)
        if (!isMatch(rel)) return
        if (!knownFiles.has(rel)) {
          knownFiles.add(rel)
          emit('add', rel)
        } else {
          emit('change', rel)
        }
      } else if (stats.isDirectory()) {
        if (rel && knownFiles.delete(rel)) {
          emit('unlink', rel)
        }
        const entries = await readdir(fullPath, {
          recursive: true,
          withFileTypes: true,
        })
        if (closed) return
        const seen = new Set<string>()
        for (const entry of entries) {
          const entryPath = resolve(entry.parentPath, entry.name)
          if (
            !entry.isFile() &&
            (!entry.isSymbolicLink() || !(await isRegularFile(entryPath)))
          ) {
            continue
          }
          if (closed) return
          const childRel = relative(rootDir, entryPath)
          if (!isMatch(childRel)) continue
          seen.add(childRel)
          if (!knownFiles.has(childRel)) {
            knownFiles.add(childRel)
            emit('add', childRel)
          }
        }
        const prefix = rel ? rel + '/' : ''
        for (const known of [...knownFiles]) {
          if (known.startsWith(prefix) && !seen.has(known)) {
            knownFiles.delete(known)
            emit('unlink', known)
          }
        }
      }
    } catch (error) {
      if (closed) return
      const code = (error as NodeJS.ErrnoException)?.code
      if (code !== 'ENOENT' && code !== 'ENOTDIR') return
      if (rel && knownFiles.delete(rel)) {
        emit('unlink', rel)
      }
      const prefix = rel ? rel + '/' : ''
      for (const known of [...knownFiles]) {
        if (known.startsWith(prefix)) {
          knownFiles.delete(known)
          emit('unlink', known)
        }
      }
      if (!rel && currentWatchRoot === rootDir) {
        attachWatcher()
      }
    }
  }

  function attachWatcher() {
    if (closed) return
    const prev = fsWatcher
    fsWatcher = undefined
    currentWatchRoot = undefined
    prev?.close()

    let watchRoot = rootDir
    for (;;) {
      try {
        readdirSync(watchRoot)
        break
      } catch {
        const parent = path.dirname(watchRoot)
        if (parent === watchRoot) return
        watchRoot = parent
      }
    }

    try {
      const nextWatcher = fsWatch(
        watchRoot,
        { recursive: true },
        (_eventType, filename) => {
          if (closed || filename == null) return
          const normalized = resolve(watchRoot, filename.replaceAll('\\', '/'))
          const rel = relative(rootDir, normalized)
          if (isOutsideRoot(rel)) return
          pending = pending.then(() => handleChange(rel)).catch(() => {})
        }
      )
      fsWatcher = nextWatcher
      currentWatchRoot = watchRoot
      const rearm = () => {
        if (closed || fsWatcher !== nextWatcher) return
        pending = pending
          .then(async () => {
            if (closed || fsWatcher !== nextWatcher) return
            attachWatcher()
            await handleChange('')
          })
          .catch(() => {})
      }
      nextWatcher.on('error', rearm)
      nextWatcher.on('close', rearm)
    } catch {}
  }

  attachWatcher()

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
      fsWatcher?.close()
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
