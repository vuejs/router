import { MagicString } from '@vue/compiler-sfc'
import picomatch from 'picomatch'
import type { Plugin } from 'vite'
import { isAbsolute, join, resolve } from 'pathe'
import type { StringFilter, UnpluginOptions } from 'unplugin'
import { extractStaticImportsFromCode } from '../../unplugin/core/ast'
import { isAbsolutePath } from '../../utils'

const REGEX_META_RE = /[-^$*+?.()|[\]{}]/g

function createLoaderPathFilter(
  globs: string | string[],
  root: string
): (id: string) => boolean {
  const patterns = (Array.isArray(globs) ? globs : [globs]).map(glob => {
    const normalized = glob.replaceAll('\\', '/')
    if (isAbsolute(normalized) || normalized.startsWith('**')) {
      return normalized
    }
    const base = resolve(root).replaceAll(REGEX_META_RE, '\0$&')
    return join(base, normalized).replaceAll('\0', '\\')
  })
  if (!patterns.length) {
    return id => !id.includes('\0')
  }
  const isMatch = picomatch(patterns, { dot: true })
  return id => !id.includes('\0') && isMatch(id.replaceAll('\\', '/'))
}

export function extractLoadersToExport(
  code: string,
  filterPaths: (id: string) => boolean,
  root: string
): string[] {
  const imports = extractStaticImportsFromCode(code, 'tsx')
  const importNames = imports.flatMap(parsed => {
    // since we run post-post, vite will add a leading slash to the specifier
    const specifier = resolve(
      root,
      isAbsolutePath(parsed.specifier)
        ? parsed.specifier.slice(1)
        : parsed.specifier
    )

    // bail out faster for anything that is not a data loader
    if (!filterPaths(specifier)) return []

    return [
      parsed.defaultImport,
      ...parsed.namedImports.map(spec => spec.local),
    ].filter((v): v is string => !!v && !v.startsWith('_'))
  })

  return importNames
}

const PLUGIN_NAME = 'vue-router:data-loaders-auto-export'

/**
 * {@link AutoExportLoaders} options.
 */
export interface AutoExportLoadersOptions {
  /**
   * Filter page components to apply the auto-export. Passed to `transform.filter.id`.
   */
  transformFilter: StringFilter

  /**
   * Globs to match the paths of the loaders.
   */
  loadersPathsGlobs: string | string[]

  /**
   * Root of the project. All paths are resolved relatively to this one.
   * @default `process.cwd()`
   */
  root?: string
}

/**
 * Vite Plugin to automatically export loaders from page components.
 *
 * @param options Options
 * @experimental - This API is experimental and can be changed in the future. It's used internally by `experimental.autoExportsDataLoaders`

 */
export function AutoExportLoaders(options: AutoExportLoadersOptions): Plugin {
  // created on the first transform after `configResolved()`, where vue-router
  // updates the options with the root of Vite
  let root: string
  let filterPaths: ReturnType<typeof createLoaderPathFilter> | undefined
  // sourcemaps are only needed for builds that emit them, vite plugins can
  // return a `null` map in dev (vite core transforms do the same)
  let needsSourcemap = true

  return {
    name: PLUGIN_NAME,
    configResolved(config) {
      needsSourcemap = config.command === 'build' && !!config.build.sourcemap
      // the root can change if the plugin instance is reused
      filterPaths = undefined
    },

    transform: {
      order: 'post',
      filter: {
        id: options.transformFilter,
      },

      handler(code) {
        if (!filterPaths) {
          root = options.root ?? process.cwd()
          filterPaths = createLoaderPathFilter(options.loadersPathsGlobs, root)
        }

        const loadersToExports = extractLoadersToExport(code, filterPaths, root)

        if (loadersToExports.length <= 0) return

        const s = new MagicString(code)
        s.append(
          `\nexport const __loaders = [\n${loadersToExports.join(',\n')}\n];\n`
        )

        return {
          code: s.toString(),
          map: needsSourcemap ? s.generateMap() : null,
        }
      },
    },
  }
}

export function createAutoExportPlugin(
  options: AutoExportLoadersOptions
): UnpluginOptions {
  return {
    name: PLUGIN_NAME,
    // Cast needed due to Vite version differences in monorepo
    vite: AutoExportLoaders(options),
  }
}
