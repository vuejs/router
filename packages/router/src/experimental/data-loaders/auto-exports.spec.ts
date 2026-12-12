import { describe, expect, it } from 'vitest'
import type { Plugin, ResolvedConfig } from 'vite'
import { AutoExportLoaders } from './auto-exports'

const root = '/project'
const pageId = '/project/src/pages/index.vue'
const code = `import useUser from '/loaders/user'

console.log(useUser)
`

function createPlugin() {
  return AutoExportLoaders({
    transformFilter: { include: '**/src/pages/**' },
    loadersPathsGlobs: '**/loaders/**',
    root,
  })
}

function setCommand(
  plugin: Plugin,
  config: {
    command: 'serve' | 'build'
    sourcemap?: boolean
  }
) {
  const resolvedConfig = {
    command: config.command,
    build: { sourcemap: config.sourcemap },
  } as unknown as ResolvedConfig
  const rawHook = plugin.configResolved
  const handler = (
    typeof rawHook === 'function' ? rawHook : rawHook?.handler
  ) as ((config: ResolvedConfig) => void) | undefined
  handler?.(resolvedConfig)
}

function transform(plugin: Plugin) {
  const hook = plugin.transform as {
    handler: (code: string, id: string) => { code: string; map: unknown }
  }
  return hook.handler(code, pageId)
}

describe('AutoExportLoaders', () => {
  it('appends the loaders export', () => {
    const result = transform(createPlugin())

    expect(result.code).toContain('export const __loaders = [\nuseUser\n];')
  })

  it('generates a sourcemap by default', () => {
    const result = transform(createPlugin())

    expect(result.map).toMatchObject({ mappings: expect.any(String) })
  })

  it('does not generate a sourcemap in dev', () => {
    const plugin = createPlugin()
    setCommand(plugin, { command: 'serve' })

    const result = transform(plugin)

    expect(result.code).toContain('export const __loaders = [\nuseUser\n];')
    expect(result.map).toBe(null)
  })

  it('generates a sourcemap for builds that emit one', () => {
    const plugin = createPlugin()
    setCommand(plugin, { command: 'build', sourcemap: true })

    const result = transform(plugin)

    expect(result.map).toMatchObject({ mappings: expect.any(String) })
  })

  it('does not generate a sourcemap for builds without one', () => {
    const plugin = createPlugin()
    setCommand(plugin, { command: 'build', sourcemap: false })

    const result = transform(plugin)

    expect(result.map).toBe(null)
  })
})
