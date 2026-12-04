import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import VueRouter from 'vue-router/vite'

/**
 * The router calls a route component without `displayName` as a lazy loader.
 * React function components are plain functions: mark each lazy page.
 */
function markRouteComponents(): Plugin {
  return {
    name: 'react-router-playground:mark-route-components',
    enforce: 'post',
    transform: {
      filter: { id: /^\0vue-router\/auto-resolver$/ },
      handler(code) {
        return (
          code.replace(
            /\(\) => import\(([^)]+)\)/g,
            '() => import($1).then(_markRouteComponent)'
          ) +
          `\nimport { defineRouteComponent as _defineRouteComponent } from '/src/router-react/defineRouteComponent.ts'` +
          `\nfunction _markRouteComponent(mod) { _defineRouteComponent(mod.default); return mod }`
        )
      },
    },
  }
}

export default defineConfig({
  plugins: [
    VueRouter({
      routesFolder: 'src/pages',
      extensions: ['.tsx'],
      dts: './src/route-map.d.ts',
      caseSensitive: true,
      experimental: { paramParsers: true },
    }),
    markRouteComponents(),
    react(),
  ],
  resolve: {
    alias: [
      // use the vue-router source code directly
      {
        find: /^vue-router\/experimental$/,
        replacement: fileURLToPath(
          new URL('../router/src/experimental/index.ts', import.meta.url)
        ),
      },
      {
        find: /^vue-router$/,
        replacement: fileURLToPath(
          new URL('../router/src/index.ts', import.meta.url)
        ),
      },
    ],
  },
  // replacements used in the vue-router source code
  define: {
    __DEV__: 'true',
    __BROWSER__: 'true',
    __FEATURE_PROD_DEVTOOLS__: 'false',
    __FEATURE_OPTIONS_API__: 'false',
    __STRIP_DEVTOOLS__: 'true',
  },
})
