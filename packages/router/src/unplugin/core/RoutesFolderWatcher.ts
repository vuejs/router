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

export type FolderWatchEvent = 'add' | 'change' | 'unlink'

export interface FolderWatcherHandle {
  on(event: FolderWatchEvent, listener: (filePath: string) => void): this
  close(): void
}

function isOutsideRoot(rel: string): boolean {
  return rel === '..' || rel.startsWith('../') || isAbsolute(rel)
}

/**
 * Reports the events of `watcher` for the files in `dir` that match, with
 * paths relative to `dir`.
 */
export function createFolderWatcher(
  dir: string,
  isMatch: (relativePath: string) => boolean,
  watcher: FileWatcher
): FolderWatcherHandle {
  const rootDir = resolve(dir)
  const cwd = watcher.options?.cwd ?? ''
  const cleanups: Array<() => void> = []

  watcher.add(rootDir)

  return {
    on(event, listener) {
      const wrapped = (filePath: string) => {
        const rel = relative(rootDir, resolve(cwd, filePath))
        if (rel && !isOutsideRoot(rel) && isMatch(rel)) listener(rel)
      }
      // the watcher is shared: each folder adds its own listeners
      watcher.setMaxListeners(watcher.getMaxListeners() + 1)
      watcher.on(event, wrapped)
      cleanups.push(() => {
        watcher.off(event, wrapped)
        watcher.setMaxListeners(watcher.getMaxListeners() - 1)
      })
      return this
    },
    close() {
      for (const cleanup of cleanups) cleanup()
      cleanups.length = 0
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

  constructor(folderOptions: RoutesFolderOptionResolved, watcher: FileWatcher) {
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

    this.watcher = createFolderWatcher(this.src, isMatch, watcher)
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
