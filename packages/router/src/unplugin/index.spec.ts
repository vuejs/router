import type { ResolvedConfig } from 'vite'
import type { UnpluginOptions } from 'unplugin'
import { describe, expect, it } from 'vitest'
import unplugin from './index'

const sampleCode = `
<script setup>
definePage({
  name: 'custom',
  path: '/custom',
})
</script>
`

type SourcemapConfig = {
  command: 'build' | 'serve'
  build: { sourcemap: boolean }
  environments: Record<string, { build: { sourcemap: boolean } }>
}

function transformPage(config: SourcemapConfig) {
  const [plugin] = unplugin.raw(
    { root: '/app', dts: false, caseSensitive: true },
    { framework: 'vite', versions: {} }
  ) as UnpluginOptions[]
  const configResolved = plugin.vite!.configResolved as (
    config: ResolvedConfig
  ) => void
  configResolved(config as ResolvedConfig)
  const transform = plugin.transform as {
    handler: (code: string, id: string) => { map: unknown }
  }
  return transform.handler(sampleCode, '/app/src/pages/basic.vue')
}

describe('unplugin sourcemaps', () => {
  it('skips the sourcemap when no environment emits one', () => {
    const result = transformPage({
      command: 'build',
      build: { sourcemap: false },
      environments: {
        client: { build: { sourcemap: false } },
        ssr: { build: { sourcemap: false } },
      },
    })

    expect(result.map).toBeNull()
  })

  it('keeps the sourcemap when an environment emits one', () => {
    const result = transformPage({
      command: 'build',
      build: { sourcemap: false },
      environments: {
        client: { build: { sourcemap: false } },
        ssr: { build: { sourcemap: true } },
      },
    })

    expect(result.map).toBeTruthy()
  })
})
