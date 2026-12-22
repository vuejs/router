import { describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'pathe'
import { isPackageInstalled } from './options'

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
