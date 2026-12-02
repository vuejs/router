import { extractComponentsGuards } from '../../src/navigationGuards'
import type { RouteRecordRaw } from '../../src/types'
import type { RouteRecordNormalized } from '../../src/matcher/types'
import { START_LOCATION_NORMALIZED } from '../../src/location'
import { components } from '../utils'
import { normalizeRouteRecord } from '../../src/matcher'
import { mockWarn } from '../vitest-mock-warn'
import { vi, describe, expect, it, beforeEach } from 'vitest'

const beforeRouteEnter = vi.fn()

const to = START_LOCATION_NORMALIZED
const from = START_LOCATION_NORMALIZED

const NoGuard: RouteRecordRaw = { path: '/', component: components.Home }
const SingleGuard: RouteRecordRaw = {
  path: '/',
  component: { ...components.Home, beforeRouteEnter },
}
const SingleGuardNamed: RouteRecordRaw = {
  path: '/',
  components: {
    default: { ...components.Home, beforeRouteEnter },
    other: { ...components.Foo, beforeRouteEnter },
  },
}

beforeEach(() => {
  beforeRouteEnter.mockReset()
})

function extractEnterGuards(records: RouteRecordRaw[]) {
  return extractComponentsGuards(
    // the tests pass no redirect records
    records.map(normalizeRouteRecord) as RouteRecordNormalized[],
    'beforeRouteEnter',
    to,
    from
  )
}

/**
 * Extracts and runs the guards of the records.
 *
 * @param records - records to extract the guards from
 * @param guardCount - expected number of extracted guards
 */
async function checkGuards(records: RouteRecordRaw[], guardCount: number) {
  beforeRouteEnter.mockClear()
  const guards = extractEnterGuards(records)
  expect(guards).toHaveLength(guardCount)
  for (const guard of guards) {
    await guard()
  }
  expect(beforeRouteEnter).toHaveBeenCalledTimes(guardCount)
}

describe('extractComponentsGuards', () => {
  mockWarn()

  it('extracts guards from one single component', async () => {
    await checkGuards([SingleGuard], 1)
  })

  it('extracts guards from multiple components (named views)', async () => {
    await checkGuards([SingleGuardNamed], 2)
  })

  it('handles no guards', async () => {
    await checkGuards([NoGuard], 0)
  })

  it('handles mixed things', async () => {
    await checkGuards([SingleGuard, SingleGuardNamed], 3)
    await checkGuards([SingleGuard, SingleGuard], 2)
    await checkGuards([SingleGuardNamed, SingleGuardNamed], 4)
  })

  it('warns if component is null', () => {
    expect(
      extractEnterGuards([
        // @ts-expect-error: invalid component
        { path: '/', component: null },
      ])
    ).toEqual([])
    expect('either missing a "component(s)" or "children"').toHaveBeenWarned()
  })

  it('warns wrong lazy component', async () => {
    const [guard] = extractEnterGuards([
      { path: '/', component: Promise.resolve(components.Home) },
    ])
    // the promise is still loaded as a lazy component
    await expect(guard()).resolves.toBe(undefined)
    expect('Promise instead of a function').toHaveBeenWarned()
  })

  it('rejects if lazy load fails', async () => {
    const [guard] = extractEnterGuards([
      { path: '/', component: () => Promise.reject(new Error('custom')) },
    ])
    await expect(guard()).rejects.toThrowError('custom')
  })

  it('preserves resolved modules in mods', async () => {
    const mod = {
      default: components.Home,
      __esModule: true,
      custom: true,
    }
    const mod2 = {
      default: components.Bar,
      __esModule: true,
      custom: true,
    }
    const record = normalizeRouteRecord({
      path: '/',
      components: { default: async () => mod, other: async () => mod2 },
    })
    expect(record.mods).toEqual({})
    const guards = extractComponentsGuards(
      [record],
      'beforeRouteEnter',
      to,
      from
    )
    await Promise.all(guards.map(guard => guard()))
    expect(record.mods).toEqual({ default: mod, other: mod2 })
  })
})
