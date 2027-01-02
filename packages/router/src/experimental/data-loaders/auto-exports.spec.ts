import { describe, expect, it } from 'vitest'
import { AutoExportLoaders, extractLoadersToExport } from './auto-exports'

describe('auto-exports', () => {
  describe('extractLoadersToExport', () => {
    it('extracts default and named imports matching the filter while skipping underscore-prefixed names', () => {
      const code = `
        import useDefaultLoader, { useUserData, _internal, usePosts as posts } from '/src/loaders/users.ts'
        import type { LoaderType } from '/src/loaders/users.ts'
        import { helper } from '/src/utils/helper.ts'
      `

      const result = extractLoadersToExport(
        code,
        id => id.includes('/src/loaders/'),
        '/app'
      )

      expect(result).toEqual(['useDefaultLoader', 'useUserData', 'posts'])
    })
  })

  describe('AutoExportLoaders', () => {
    it('appends __loaders export for matching relative globs even when root contains regex metacharacters', () => {
      const root = '/app/(group)/my+project'
      const plugin = AutoExportLoaders({
        transformFilter: /pages\/.*\.vue$/,
        loadersPathsGlobs: 'src/loaders/**/*',
        root,
      })

      const transform = plugin.transform as {
        handler: (
          code: string,
          id: string
        ) => { code: string; map: unknown } | undefined
      }

      const result = transform.handler(
        `import { useUser } from '/src/loaders/user.ts'\nexport default {}`,
        `${root}/src/pages/index.vue`
      )

      expect(result?.code).toContain('export const __loaders = [\nuseUser\n];')
      expect(result?.map).toBeTruthy()
    })

    it('supports parent-relative loader globs and skips sourcemaps when disabled', () => {
      const root = '/workspace/apps/web'
      const plugin = AutoExportLoaders({
        transformFilter: /pages\/.*\.vue$/,
        loadersPathsGlobs: ['../shared/loaders/**/*', 'src/loaders/**/*'],
        root,
      })

      const configResolved = plugin.configResolved as (config: any) => void
      configResolved({ command: 'build', build: { sourcemap: false } })

      const transform = plugin.transform as {
        handler: (
          code: string,
          id: string
        ) => { code: string; map: unknown } | undefined
      }

      const result = transform.handler(
        `import { useShared } from '../shared/loaders/auth.ts'\nexport default {}`,
        `${root}/src/pages/index.vue`
      )

      expect(result?.code).toContain(
        'export const __loaders = [\nuseShared\n];'
      )
      expect(result?.map).toBeNull()
    })

    it('uses the current root when the plugin is reused with another config', () => {
      const options = {
        transformFilter: /pages\/.*\.vue$/,
        loadersPathsGlobs: ['src/loaders/*', '/workspace/shared/loaders/*'],
        root: '/workspace/web',
      }
      const plugin = AutoExportLoaders(options)
      const configResolved = plugin.configResolved as (config: any) => void
      const transform = plugin.transform as {
        handler: (code: string, id: string) => { code: string } | undefined
      }
      const loadersExport =
        'export const __loaders = [\nuseUser,\nuseShared\n];'

      configResolved({ command: 'serve' })
      expect(
        transform.handler(
          `import { useUser } from '/src/loaders/user.ts'\nimport { useShared } from '../shared/loaders/auth.ts'`,
          '/workspace/web/src/pages/index.vue'
        )?.code
      ).toContain(loadersExport)

      options.root = '/workspace/apps/admin'
      configResolved({ command: 'serve' })
      expect(
        transform.handler(
          `import { useUser } from '/src/loaders/user.ts'\nimport { useShared } from '../../shared/loaders/auth.ts'`,
          '/workspace/apps/admin/src/pages/index.vue'
        )?.code
      ).toContain(loadersExport)
    })
  })
})
