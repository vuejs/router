import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // use the vue-router source code directly
      'vue-router/experimental': fileURLToPath(
        new URL('../router/src/experimental/index.ts', import.meta.url)
      ),
      'vue-router': fileURLToPath(
        new URL('../router/src/index.ts', import.meta.url)
      ),
    },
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
