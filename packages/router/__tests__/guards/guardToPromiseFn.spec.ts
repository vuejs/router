import { guardToPromiseFn } from '../../src/navigationGuards'
import { START_LOCATION_NORMALIZED } from '../../src/location'
import { ErrorTypes } from '../../src/errors'
import type { NavigationGuard } from '../../src/typed-routes'
import { mockWarn } from '../vitest-mock-warn'
import { vi, describe, expect, it } from 'vitest'

const NEXT_DEPRECATION_MESSAGE =
  'The `next()` callback in navigation guards is deprecated.'
const NEXT_NOT_CALLED_MESSAGE = 'callback was never called'

const to = START_LOCATION_NORMALIZED
const from = {
  ...START_LOCATION_NORMALIZED,
  path: '/other',
  fullPath: '/other',
}

const runGuard = (guard: NavigationGuard) => guardToPromiseFn(guard, to, from)()

const aborted = { from, to, type: ErrorTypes.NAVIGATION_ABORTED }
// a redirect starts from the location the guard rejected
const redirected = (target: unknown) => ({
  from: to,
  to: target,
  type: ErrorTypes.NAVIGATION_GUARD_REDIRECT,
})

describe('guardToPromiseFn', () => {
  // a test fails if it has a warning without an assertion: this also checks
  // that the guards with no `next` parameter never warn
  mockWarn()

  describe('returned value', () => {
    it('calls the guard with to, from, and next', async () => {
      const spy = vi.fn<NavigationGuard>((_to, _from) => {})
      await runGuard(spy)
      expect(spy).toHaveBeenCalledWith(to, from, expect.any(Function))
    })

    it('resolves if no value is returned', async () => {
      await expect(runGuard((_to, _from) => {})).resolves.toBe(undefined)
    })

    it('resolves if true is returned', async () => {
      await expect(runGuard((_to, _from) => true)).resolves.toBe(undefined)
    })

    it('rejects if false is returned', async () => {
      await expect(runGuard((_to, _from) => false)).rejects.toMatchObject(
        aborted
      )
    })

    it('rejects if async false is returned', async () => {
      await expect(runGuard(async (_to, _from) => false)).rejects.toMatchObject(
        aborted
      )
    })

    it('rejects if a string location is returned', async () => {
      await expect(runGuard((_to, _from) => '/new')).rejects.toMatchObject(
        redirected('/new')
      )
    })

    it('rejects if an object location is returned', async () => {
      const redirectTo = { path: '/new' }
      await expect(runGuard((_to, _from) => redirectTo)).rejects.toMatchObject(
        redirected(redirectTo)
      )
    })

    it('rejects if an error is returned', async () => {
      const error = new Error('nope')
      await expect(runGuard((_to, _from) => error)).rejects.toBe(error)
    })

    it('rejects if guard rejects a Promise', async () => {
      const error = new Error('nope')
      await expect(
        runGuard(async (_to, _from) => {
          throw error
        })
      ).rejects.toBe(error)
    })

    it('rejects if guard throws an error', async () => {
      const error = new Error('nope')
      await expect(
        runGuard((_to, _from) => {
          throw error
        })
      ).rejects.toBe(error)
    })
  })

  // a guard that declares a third parameter must call it
  describe('deprecated next() callback', () => {
    it('resolves if next is called with no arguments', async () => {
      await expect(runGuard((_to, _from, next) => next())).resolves.toBe(
        undefined
      )
      expect(NEXT_DEPRECATION_MESSAGE).toHaveBeenWarned()
    })

    it('resolves if next is called with true', async () => {
      await expect(runGuard((_to, _from, next) => next(true))).resolves.toBe(
        undefined
      )
      expect(NEXT_DEPRECATION_MESSAGE).toHaveBeenWarned()
    })

    it('resolves if next is called later', async () => {
      await expect(
        runGuard((_to, _from, next) => {
          setTimeout(next, 10)
        })
      ).resolves.toBe(undefined)
      expect(NEXT_DEPRECATION_MESSAGE).toHaveBeenWarned()
    })

    it('rejects if next is called with false', async () => {
      await expect(
        runGuard((_to, _from, next) => next(false))
      ).rejects.toMatchObject(aborted)
      expect(NEXT_DEPRECATION_MESSAGE).toHaveBeenWarned()
    })

    it('rejects if next is called with a string location', async () => {
      await expect(
        runGuard((_to, _from, next) => next('/new'))
      ).rejects.toMatchObject(redirected('/new'))
      expect(NEXT_DEPRECATION_MESSAGE).toHaveBeenWarned()
    })

    it('rejects if next is called with an object location', async () => {
      const redirectTo = { path: '/new' }
      await expect(
        runGuard((_to, _from, next) => next(redirectTo))
      ).rejects.toMatchObject(redirected(redirectTo))
      expect(NEXT_DEPRECATION_MESSAGE).toHaveBeenWarned()
    })

    it('rejects if next is called with an error', async () => {
      const error = new Error('nope')
      await expect(runGuard((_to, _from, next) => next(error))).rejects.toBe(
        error
      )
      expect(NEXT_DEPRECATION_MESSAGE).toHaveBeenWarned()
    })

    it('rejects if guard rejects a Promise', async () => {
      const error = new Error('nope')
      await expect(
        runGuard(async (_to, _from, _next) => {
          throw error
        })
      ).rejects.toBe(error)
    })

    it('rejects if guard throws an error', async () => {
      const error = new Error('nope')
      await expect(
        runGuard((_to, _from, _next) => {
          throw error
        })
      ).rejects.toBe(error)
    })

    it('warns only once if next is called multiple times', async () => {
      await expect(
        runGuard((_to, _from, next) => {
          next()
          next()
        })
      ).resolves.toBe(undefined)
      expect(NEXT_DEPRECATION_MESSAGE).toHaveBeenWarnedTimes(1)
      expect('called more than once').toHaveBeenWarned()
    })

    it('warns if an async guard resolves without calling next', async () => {
      await expect(
        runGuard(async (_to, _from, _next) => {})
      ).rejects.toThrowError('Invalid navigation guard')
      expect(NEXT_NOT_CALLED_MESSAGE).toHaveBeenWarned()
    })

    it('warns if guard returns a value without calling next', async () => {
      await expect(runGuard((_to, _from, _next) => false)).rejects.toThrowError(
        'Invalid navigation guard'
      )
      expect(NEXT_NOT_CALLED_MESSAGE).toHaveBeenWarned()
    })
  })
})
