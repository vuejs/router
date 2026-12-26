import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import Module from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'pathe'
import { isPackageInstalled, resolveOptions } from './options'

describe('resolveOptions', () => {
  // applies the changes of `NODE_PATH`
  const initNodePath = () =>
    (Module as unknown as { _initPaths(): void })._initPaths()

  // pnpm sets it, so typescript would resolve from any folder
  beforeEach(() => {
    vi.stubEnv('NODE_PATH', '')
    initNodePath()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    initNodePath()
  })

  it('enables `dts` by default only if typescript is installed in the root', async () => {
    const root = await mkdtemp(join(tmpdir(), 'vue-router-dts-default-'))
    try {
      expect(resolveOptions({ root }).dts).toBe(false)

      const packageDir = join(root, 'node_modules/typescript')
      await mkdir(packageDir, { recursive: true })
      await writeFile(join(packageDir, 'package.json'), '{}')
      expect(resolveOptions({ root }).dts).toBe(true)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})

describe('isPackageInstalled', () => {
  it('returns true for installed packages and false for missing ones', () => {
    expect(isPackageInstalled('typescript')).toBe(true)
    expect(isPackageInstalled('pathe')).toBe(true)
    expect(isPackageInstalled('definitely-not-a-real-package-xyz')).toBe(false)
  })

  it('resolves relative to the given root directory', async () => {
    const root = await mkdtemp(join(tmpdir(), 'vue-router-pkg-check-'))
    const name = 'vue-router-root-resolution-fixture'
    try {
      const packageDir = join(root, 'node_modules', name)
      await mkdir(packageDir, { recursive: true })
      await writeFile(
        join(packageDir, 'package.json'),
        JSON.stringify({ name, exports: './index.js' })
      )
      await writeFile(join(packageDir, 'index.js'), 'module.exports = {}')

      expect(isPackageInstalled(name)).toBe(false)
      expect(isPackageInstalled(name, root)).toBe(true)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('detects packages without a runtime entry', async () => {
    const root = await mkdtemp(join(tmpdir(), 'vue-router-pkg-check-'))
    const name = 'vue-router-types-only-fixture'
    try {
      const packageDir = join(root, 'node_modules', name)
      await mkdir(packageDir, { recursive: true })
      await writeFile(
        join(packageDir, 'package.json'),
        JSON.stringify({ name, types: './index.d.ts' })
      )

      expect(isPackageInstalled(name, root)).toBe(true)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
