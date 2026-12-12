import type { ResolvedOptions } from '../options'
import type { TreeNode } from './tree'
import { RouteTree } from './tree'
import { promises as fs } from 'node:fs'
import { asRoutePath, ImportsMap, logTree, throttle } from './utils'
import { generateRouteNamedMap } from '../codegen/generateRouteMap'
import { generateRouteFileInfoMap } from '../codegen/generateRouteFileInfoMap'
import { MODULE_ROUTES_PATH } from './moduleConstants'
import { generateRouteRecords } from '../codegen/generateRouteRecords'
import { glob } from 'tinyglobby'
import { dirname, parse as parsePathe, relative, resolve } from 'pathe'
import type { ServerContext } from '../options'
import { getRouteBlock } from './customBlock'
import type { HandlerContext } from './RoutesFolderWatcher'
import {
  RoutesFolderWatcher,
  resolveFolderOptions,
} from './RoutesFolderWatcher'
import { generateDTS as _generateDTS } from '../codegen/generateDTS'
import { definePageTransform, extractDefinePageInfo } from './definePage'
import { EditableTreeNode } from './extendRoutes'
import { toStringLiteral, ts } from '../utils'
import { generateRouteResolver } from '../codegen/generateRouteResolver'
import {
  generateReplacedFilesWarnings,
  warnDeprecatedDefaultViews,
  warnReplacedFiles,
  warnSameUrlPages,
} from '../codegen/generateReplacedFilesWarnings'
import { generateAliasWarnings } from '../codegen/generateAliasWarnings'
import { type FSWatcher, watch as fsWatch } from 'chokidar'
import type { ParamParsersMap } from '../codegen/generateParamParsers'
import {
  generateParamParsersTypesDeclarations,
  generateCustomParamParsersList,
  scanParamParserFiles,
  warnMissingParamParsers,
  collectMissingParamParsers,
  addParamParserToMap,
} from '../codegen/generateParamParsers'
import picomatch from 'picomatch'

function rendersFile(node: TreeNode, filePath: string) {
  for (const component of node.value.components.values()) {
    if (component === filePath) return true
  }
  return false
}

export function createRoutesContext(options: ResolvedOptions) {
  const { dts: preferDTS, root, routesFolder } = options
  const dts =
    preferDTS === false
      ? false
      : preferDTS === true
        ? resolve(root, 'typed-router.d.ts')
        : resolve(root, preferDTS)
  const dtsDir = dts ? dirname(dts) : root

  const routeTree = new RouteTree(options)
  const editableRoutes = new EditableTreeNode(routeTree.root)

  const logger = new Proxy(console, {
    get(target, prop) {
      const res = Reflect.get(target, prop)
      if (typeof res === 'function') {
        return options.logs ? res : () => {}
      }
      return res
    },
  })

  // populated by the initial scan pages
  const watchers: Array<FSWatcher | RoutesFolderWatcher> = []
  const paramParsersMap: ParamParsersMap = new Map()

  async function scanPages(startWatchers = true) {
    if (options.extensions.length < 1) {
      throw new Error(
        '"extensions" cannot be empty. Please specify at least one extension.'
      )
    }

    // watchers keep the tree up to date
    if (watchers.length > 0) {
      return
    }

    // start from scratch to drop pages removed since the last scan
    routeTree.clear()
    paramParsersMap.clear()

    const paramParsersInclude = options.experimental.paramParsers?.include ?? []
    const paramParsersExclude = options.experimental.paramParsers?.exclude ?? []
    const isParamParserExcluded = paramParsersExclude.length
      ? picomatch(paramParsersExclude)
      : () => false
    const isParamParserIncluded = paramParsersInclude.length
      ? picomatch(paramParsersInclude)
      : () => false

    // get the initial list of pages
    await Promise.all([
      ...routesFolder
        .map(folder => resolveFolderOptions(options, folder))
        .map(folder => {
          if (startWatchers) {
            watchers.push(setupWatcher(new RoutesFolderWatcher(folder)))
          }

          // the ignore option must be relative to cwd or absolute
          const ignorePattern = folder.exclude.map(f =>
            // if it starts with ** then it will work as expected
            f.startsWith('**') ? f : relative(folder.src, f)
          )

          return glob(folder.pattern, {
            cwd: folder.src,
            // TODO: do they return the symbolic link path or the original file?
            // followSymbolicLinks: false,
            ignore: ignorePattern,
            expandDirectories: false,
          }).then(files =>
            Promise.all(
              files
                // ensure consistent files in Windows/Unix and absolute paths
                .map(file => resolve(folder.src, file))
                .map(file =>
                  addPage({
                    routePath: asRoutePath(folder, file),
                    filePath: file,
                  })
                )
            )
          )
        }),
      ...(options.experimental.paramParsers?.dir.map(folder => {
        if (startWatchers) {
          watchers.push(
            setupParamParserWatcher(
              fsWatch('.', {
                cwd: folder,
                ignoreInitial: true,
                ignorePermissionErrors: true,
                ignored: (filePath, stats) => {
                  // let folders pass, they are ignored by the glob pattern
                  if (!stats || stats.isDirectory()) {
                    return false
                  }

                  const fileName = relative(folder, filePath)
                  return (
                    !isParamParserIncluded(fileName) ||
                    isParamParserExcluded(fileName)
                  )
                },
              }),
              folder
            )
          )
        }

        return scanParamParserFiles(
          folder,
          paramParsersInclude,
          paramParsersExclude
        ).then(async paramParserFiles => {
          await Promise.all(
            paramParserFiles.map(file =>
              addParamParserToMap(file, folder, dtsDir, paramParsersMap)
            )
          )
          logger.log(
            'Parsed param parsers',
            [...paramParsersMap].map(p => p[0])
          )
        })
      }) || []),
    ])

    for (const route of editableRoutes) {
      await options.extendRoute?.(route)
    }

    // immediately write the files without the throttle
    await _writeConfigFiles()
  }

  /**
   * Names of the params of the routes that render `filePath`: its routes and
   * their children.
   */
  function getRoutePropNames(filePath: string): string[] {
    const names = new Set<string>()
    for (const node of routeTree.getChildrenDeep()) {
      if (!rendersFile(node, filePath)) continue
      for (const route of [node, ...node.getChildrenDeep()]) {
        for (const param of route.params) {
          names.add(param.paramName)
        }
      }
    }
    return Array.from(names)
  }

  /**
   * Joined prop names declared by the last transform of each page with
   * `definePage({ props: true })`.
   */
  const declaredRoutePropNames = new Map<string, string>()

  /**
   * Reloads the pages whose route props changed since their last transform.
   * Params are inherited from parents and children, so any page can change
   * the props of another one.
   */
  function invalidateStaleRouteProps() {
    for (const [filePath, declaredNames] of declaredRoutePropNames) {
      const names = getRoutePropNames(filePath).join()
      if (names !== declaredNames) {
        declaredRoutePropNames.set(filePath, names)
        server?.invalidatePage(filePath)
      }
    }
  }

  async function writeRouteInfoToNode(node: TreeNode, filePath: string) {
    const content = await fs.readFile(filePath, 'utf8')
    // TODO: track if it changed and to not always trigger HMR
    const definedPageInfo = extractDefinePageInfo(content, filePath)
    node.setDefinePageImport(
      filePath,
      definedPageInfo?.hasRemainingProperties ?? false
    )
    // TODO: track if it changed and if generateRoutes should be called again
    const routeBlock = getRouteBlock(filePath, content, options)
    // TODO: should warn if hasDefinePage and customRouteBlock
    // if (routeBlock) logger.log(routeBlock)

    node.setCustomRouteBlock(filePath, {
      ...routeBlock,
      ...definedPageInfo,
    })

    server?.invalidatePage(filePath)
  }

  async function addPage(
    { filePath, routePath }: HandlerContext,
    triggerExtendRoute = false
  ) {
    logger.log(`added "${routePath}" for "${filePath}"`)
    const node = routeTree.insert(routePath, filePath)
    await writeRouteInfoToNode(node, filePath)

    if (triggerExtendRoute) {
      await options.extendRoute?.(new EditableTreeNode(node))
    }

    server?.updateRoutes()
  }

  async function updatePage({ filePath, routePath }: HandlerContext) {
    logger.log(`updated "${routePath}" for "${filePath}"`)
    const node = routeTree.getChild(filePath)
    if (!node) {
      logger.warn(`Cannot update "${filePath}": Not found.`)
      return
    }
    await writeRouteInfoToNode(node, filePath)
    await options.extendRoute?.(new EditableTreeNode(node))
    // no need to manually trigger the update of vue-router/auto-routes because
    // the change of the vue file will trigger HMR
    // server?.invalidate(filePath)
    server?.updateRoutes()
  }

  function removePage({ filePath, routePath }: HandlerContext) {
    logger.log(`remove "${routePath}" for "${filePath}"`)
    routeTree.removeChild(filePath)
    declaredRoutePropNames.delete(filePath)
    server?.updateRoutes()
  }

  function setupParamParserWatcher(watcher: FSWatcher, cwd: string) {
    logger.log(`🤖 Scanning param parsers in ${cwd}`)
    return watcher
      .on('add', async file => {
        await addParamParserToMap(file, cwd, dtsDir, paramParsersMap)
        writeConfigFiles()
      })
      .on('change', async file => {
        await addParamParserToMap(file, cwd, dtsDir, paramParsersMap)
        writeConfigFiles()
      })
      .on('unlink', file => {
        paramParsersMap.delete(parsePathe(file).name)
        writeConfigFiles()
      })
  }

  function setupWatcher(watcher: RoutesFolderWatcher) {
    logger.log(`🤖 Scanning files in ${watcher.src}`)

    return watcher
      .on('change', async ctx => {
        await updatePage(ctx)
        writeConfigFiles()
      })
      .on('add', async ctx => {
        await addPage(ctx, true)
        writeConfigFiles()
      })
      .on('unlink', ctx => {
        removePage(ctx)
        writeConfigFiles()
      })

    // TODO: handle folder removal: apparently chokidar only emits a raw event when deleting a folder instead of the
    // unlinkDir event
  }

  function generateResolver() {
    const importsMap = new ImportsMap()

    const resolverCode = generateRouteResolver(
      routeTree.root,
      options,
      importsMap,
      paramParsersMap
    )

    // generate the list of imports
    let imports = importsMap.toString()
    // add an empty line for readability
    if (imports) {
      imports += '\n'
    }

    // collect missing param parsers and generate runtime errors
    const missingParsers = collectMissingParamParsers(
      routeTree.root,
      paramParsersMap
    )
    let missingParserErrors = ''
    if (missingParsers.length > 0) {
      missingParserErrors =
        '\n' +
        missingParsers
          .map(
            ({ parser, routePath, filePaths }) =>
              `console.error(${toStringLiteral(`[vue-router] Parameter parser "${parser}" not found for route "${routePath}". File: ${filePaths.join(', ')}`)})`
          )
          .join('\n') +
        '\n'
    }

    warnReplacedFiles(routeTree)
    warnSameUrlPages(routeTree)
    warnDeprecatedDefaultViews(routeTree)
    const replacedFilesWarns = generateReplacedFilesWarnings(routeTree)
    const aliasWarns = generateAliasWarnings(routeTree.root)

    const dynamicResolver = options.resolver === 'dynamic'
    const hmr = ts`
export function handleHotUpdate(_router, _hotUpdateCallback) {
  if (import.meta.hot) {
    import.meta.hot.data.router = _router
    import.meta.hot.data.router_hotUpdateCallback = _hotUpdateCallback
  }
}

if (import.meta.hot) {${
      dynamicResolver
        ? `
  const generatedRecords = new Set(resolver.getRoutes())`
        : ''
    }
  import.meta.hot.accept((mod) => {
    const router = import.meta.hot.data.router
    if (!router) {
      import.meta.hot.invalidate('[vue-router:HMR] Cannot replace the resolver because there is no active router. Reloading.')
      return
    }${
      dynamicResolver
        ? `
    // keep the routes added at runtime
    for (const record of resolver.getRoutes()) {
      if (!generatedRecords.has(record)) {
        // point to the new version of a page parent or alias
        for (const key of ['parent', 'aliasOf']) {
          const target = record[key]
          if (generatedRecords.has(target)) {
            record[key] = mod.resolver.getRoute(target.name) || target
          }
        }
        mod.resolver.addRoute(record)
      }
    }`
        : ''
    }
    router._hmrReplaceResolver(mod.resolver)
    // call the hotUpdateCallback for custom updates
    import.meta.hot.data.router_hotUpdateCallback?.(mod.resolver)
    const route = router.currentRoute.value
    router.replace({
      path: route.path,
      query: route.query,
      hash: route.hash,
      force: true
    })
  })
}`

    const newAutoResolver = `${imports}${replacedFilesWarns}\n${aliasWarns}\n${missingParserErrors}${resolverCode}\n${hmr}`

    // prepend it to the code
    return newAutoResolver
  }

  function generateRoutes() {
    const importsMap = new ImportsMap()

    const routeList = `export const routes = ${generateRouteRecords(
      routeTree.root,
      options,
      importsMap
    )}\n`

    const hmr = ts`
export function handleHotUpdate(_router, _hotUpdateCallback) {
  if (import.meta.hot) {
    import.meta.hot.data.router = _router
    import.meta.hot.data.router_hotUpdateCallback = _hotUpdateCallback
  }
}

if (import.meta.hot) {
  import.meta.hot.accept((mod) => {
    const router = import.meta.hot.data.router
    if (!router) {
      import.meta.hot.invalidate('[vue-router:HMR] Cannot replace the routes because there is no active router. Reloading.')
      return
    }
    router.clearRoutes()
    for (const route of mod.routes) {
      router.addRoute(route)
    }
    // call the hotUpdateCallback for custom updates
    import.meta.hot.data.router_hotUpdateCallback?.(mod.routes)
    const route = router.currentRoute.value
    router.replace({
      ...route,
      // NOTE: we should be able to just do ...route but the router
      // currently skips resolving and can give errors with renamed routes
      // so we explicitly set remove matched and name
      name: undefined,
      matched: undefined,
      force: true
    })
  })
}
`

    // generate the list of imports
    let imports = importsMap.toString()
    // add an empty line for readability
    if (imports) {
      imports += '\n'
    }

    warnReplacedFiles(routeTree)
    warnSameUrlPages(routeTree)
    warnDeprecatedDefaultViews(routeTree)
    const replacedFilesWarns = generateReplacedFilesWarnings(routeTree)

    const newAutoRoutes = `${imports}${replacedFilesWarns}\n${routeList}${hmr}\n`

    // prepend it to the code
    return newAutoRoutes
  }

  function generateDTS() {
    if (options.experimental.paramParsers?.dir.length) {
      warnMissingParamParsers(routeTree.root, paramParsersMap)
    }

    const autoRoutes = _generateDTS({
      routesModule: MODULE_ROUTES_PATH,
      routeNamedMap: generateRouteNamedMap(
        routeTree.root,
        options,
        paramParsersMap
      ),
      routeFileInfoMap: generateRouteFileInfoMap(routeTree.root, {
        root,
      }),
      paramsTypesDeclaration:
        generateParamParsersTypesDeclarations(paramParsersMap),
      customParamsTypeList: generateCustomParamParsersList(paramParsersMap),
      dynamicResolver: options.resolver === 'dynamic',
    })

    // TODO: parser auto copmlete for definePage
    // const paramParserListType = generateParamParserListTypes([...paramParsers])

    return autoRoutes
  }

  let lastDTS: string | undefined
  async function _writeConfigFiles() {
    logger.time('writeConfigFiles')

    if (options.beforeWriteFiles) {
      await options.beforeWriteFiles(editableRoutes)
      logger.timeLog('writeConfigFiles', 'beforeWriteFiles()')
    }

    logTree(routeTree.root, logger.log)
    invalidateStaleRouteProps()
    if (dts) {
      const content = generateDTS()
      if (lastDTS !== content) {
        await fs.mkdir(dirname(dts), { recursive: true })
        await fs.writeFile(dts, content, 'utf-8')
        logger.timeLog('writeConfigFiles', 'wrote dts file')
        lastDTS = content
        // TODO: only update routes if routes changed (this includes definePage changes)
        // but do not update routes if only the component want updated
        // currently, this doesn't trigger if definePage meta properties changed
        server?.updateRoutes()
      }
    }
    logger.timeEnd('writeConfigFiles')
  }

  // debounce of 100ms + throttle of 500ms
  // => Initially wait 100ms (renames are actually remove and add but we rather write once) (debounce)
  // subsequent calls after the first execution will wait 500ms-100ms to execute (throttling)
  const writeConfigFiles = throttle(_writeConfigFiles, 500, 100)

  function stopWatcher() {
    if (watchers.length) {
      logger.log('🛑 stopping watcher')
      watchers.forEach(watcher => watcher.close())
      watchers.length = 0
    }
  }

  let server: ServerContext | undefined
  function setServerContext(_server: ServerContext) {
    server = _server
  }

  return {
    scanPages,
    writeConfigFiles,

    setServerContext,
    stopWatcher,

    generateRoutes,
    generateResolver,

    definePageTransform(
      code: string,
      id: string,
      transformOptions?: { sourcemap?: boolean }
    ) {
      // only set again if the page still uses `props: true`
      declaredRoutePropNames.delete(id)
      return definePageTransform({
        code,
        id,
        ...transformOptions,
        getRoutePropNames(filePath) {
          const names = getRoutePropNames(filePath)
          declaredRoutePropNames.set(filePath, names.join())
          return names
        },
      })
    },
  }
}
