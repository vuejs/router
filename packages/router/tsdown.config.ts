import { type InlineConfig } from 'tsdown'
import pkg from './package.json' with { type: 'json' }
import fs from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

const banner = `
/*!
 * ${pkg.name} v${pkg.version}
 * (c) ${new Date().getFullYear()} Eduardo San Martin Morote
 * @license MIT
 */
`.trim()

const commonOptions = {
  sourcemap: false,
  format: ['esm'],
  entry: {
    'vue-router': './src/index.ts',
  },
  outputOptions: {
    banner,
    name: 'VueRouter',
    globals: {
      vue: 'Vue',
      '@vue/devtools-api': 'VueDevtoolsApi',
    },
  },
  define: {
    __DEV__: `(process.env.NODE_ENV !== 'production')`,
    // this is only used during tests
    __TEST__: 'false',
    // If the build is expected to run directly in the browser (global / esm builds)
    // FIXME: makes no sense anymore
    __BROWSER__: 'true',
    // is replaced by the vite vue plugin
    __FEATURE_PROD_DEVTOOLS__: `__VUE_PROD_DEVTOOLS__`,
    // is replaced by the vite vue plugin
    __FEATURE_OPTIONS_API__: `__VUE_OPTIONS_API__`,
    // by default we keep them
    __STRIP_DEVTOOLS__: `false`,
  },
  dts: false,
  // TODO: remove in v5
  async onSuccess() {
    // write a stub file for vue-router.esm-bundler.js
    await fs.writeFile(
      resolve(__dirname, 'dist/vue-router.esm-bundler.js'),
      `
console.warn("[vue-router]: importing from 'vue-router/dist/vue-router.esm-bundler.js' is deprecated. Use 'vue-router' directly.")
export * from './vue-router.js'
`.trimStart()
    )
  },
  deps: {
    // Externalize everything and avoid mistakenly including dependencies in the
    // bundle of vue-router runtime
    neverBundle: true,
  },
} satisfies InlineConfig

const esm = {
  ...commonOptions,
  name: 'vue-router esm',
  entry: {
    ...commonOptions.entry,
    'experimental/index': './src/experimental/index.ts',
    'experimental/vapor': './src/experimental/vapor/index.ts',
    'experimental/pinia-colada':
      './src/experimental/data-loaders/entries/pinia-colada.ts',
    'options-api': './src/experimental/options-api.ts',
  },
  platform: 'neutral',
  dts: true,
  // sourcemap: true,
} satisfies InlineConfig

const esmBrowser = {
  ...commonOptions,
  name: 'vue-router esm-browser',
  outputOptions: {
    ...commonOptions.outputOptions,
    entryFileNames: 'vue-router.esm-browser.js',
  },
  define: {
    ...commonOptions.define,
    __DEV__: 'true',
    __FEATURE_PROD_DEVTOOLS__: 'true',
    // no bundler to replace __VUE_OPTIONS_API__
    __FEATURE_OPTIONS_API__: 'true',
  },
} satisfies InlineConfig

const esmBrowserProd = {
  ...esmBrowser,
  name: 'vue-router esm-browser prod',
  target: 'es2015',
  minify: true,
  outputOptions: {
    ...esmBrowser.outputOptions,
    entryFileNames: 'vue-router.esm-browser.prod.js',
  },
  define: {
    ...esmBrowser.define,
    __DEV__: 'false',
    __FEATURE_PROD_DEVTOOLS__: 'false',
  },
} satisfies InlineConfig

const cjs = {
  ...commonOptions,
  name: 'vue-router cjs',
  format: 'cjs',
  outputOptions: {
    ...commonOptions.outputOptions,
    entryFileNames: 'vue-router.cjs',
  },
  define: {
    ...commonOptions.define,
    // TODO: what is the right value
    __BROWSER__: 'false',
    __FEATURE_PROD_DEVTOOLS__: `false`,
    // no bundler to replace __VUE_OPTIONS_API__
    __FEATURE_OPTIONS_API__: 'true',
  },
} satisfies InlineConfig

const cjsProd = {
  ...cjs,
  name: 'vue-router cjs prod',
  minify: true,
  outputOptions: {
    ...cjs.outputOptions,
    entryFileNames: 'vue-router.prod.cjs',
  },
} satisfies InlineConfig

const iife = {
  ...commonOptions,
  format: 'iife',
  name: 'vue-router iife',
  outputOptions: {
    ...commonOptions.outputOptions,
    entryFileNames: 'vue-router.global.js',
  },
  define: {
    ...commonOptions.define,
    __DEV__: 'true',
    // the new devtools api does not have iife support and are too heavy
    __FEATURE_PROD_DEVTOOLS__: `false`,
    // no bundler to replace __VUE_OPTIONS_API__
    __FEATURE_OPTIONS_API__: 'true',
    __STRIP_DEVTOOLS__: `true`,
  },
  deps: {
    // left out in prod but not in regular build
    alwaysBundle: ['nostics'],
    onlyBundle: ['nostics'],
    neverBundle: ['vue', '@vue/devtools-api'],
  },
} satisfies InlineConfig

const iifeProd = {
  ...iife,
  deps: {
    ...iife.deps,
    onlyBundle: [],
  },
  target: 'es2015',
  name: 'vue-router iife prod',
  minify: true,
  outputOptions: {
    ...iife.outputOptions,
    entryFileNames: 'vue-router.global.prod.js',
  },
  define: {
    ...iife.define,
    __DEV__: 'false',
    __FEATURE_PROD_DEVTOOLS__: `false`,
  },
} satisfies InlineConfig

// Unplugin build configuration
const unplugin = {
  format: ['cjs', 'esm'] as const,
  entry: {
    'unplugin/index': './src/unplugin/index.ts',
    'unplugin/options': './src/unplugin/options.ts',
    'unplugin/vite': './src/unplugin/vite.ts',
    'unplugin/webpack': './src/unplugin/webpack.ts',
    'unplugin/rollup': './src/unplugin/rollup.ts',
    'unplugin/rolldown': './src/unplugin/rolldown.ts',
    'unplugin/esbuild': './src/unplugin/esbuild.ts',
    'unplugin/types': './src/unplugin/types.ts',
  },
  platform: 'node' as const,
  dts: {
    enabled: true,
    tsc: {
      eager: true,
    },
  },
  name: 'unplugin',
  deps: {
    // avoid inlining rolldown and other unplugin deps
    neverBundle: true,
  },
  checks: {
    // FIXME: this currently fails for no reason, maybe a bug in rolldown?
    importIsUndefined: false,
  },
  sourcemap: false,
  outputOptions: {
    banner,
    exports: 'named',
  },
} satisfies InlineConfig

// Language plugins
const volar = {
  format: ['cjs'] as const,
  name: 'volar',
  entry: {
    'volar/sfc-route-blocks': './src/volar/entries/sfc-route-blocks.ts',
    'volar/sfc-typed-router': './src/volar/entries/sfc-typed-router.ts',
    'content-mapper/sfc-typed-router':
      './src/content-mapper/sfc-typed-router.ts',
  },
  deps: {
    // these are part of volar core
    neverBundle: ['@vue/language-core', 'muggle-string', 'pathe'],
  },
  // Use VueCodegenPlugin from the installed mapper for TypeScript 7.
  dts: { entry: 'src/volar/entries/*.ts' },
  sourcemap: false,
  outputOptions: {
    banner,
  },
} satisfies InlineConfig

export default [
  //
  esm,
  esmBrowser,
  esmBrowserProd,
  cjs,
  cjsProd,
  iife,
  iifeProd,
  unplugin,
  volar,
]
