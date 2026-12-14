// https://github.com/posva/jest-mock-warn/blob/master/src/index.js

import { format } from 'node:util'
import { afterEach, beforeEach, expect, type MockInstance, vi } from 'vitest'

// match the printed message, e.g. `console.warn('%s', message)`
const toMessage = (args: unknown[]) => format(...args)

export function mockWarn() {
  expect.extend({
    toHaveBeenWarned(received: string | RegExp) {
      asserted.set(received.toString(), received)
      const passed = warn.mock.calls.some(args =>
        typeof received === 'string'
          ? toMessage(args).indexOf(received) > -1
          : received.test(toMessage(args))
      )
      if (passed) {
        return {
          pass: true,
          message: () => `expected "${received}" not to have been warned.`,
        }
      } else {
        const msgs = warn.mock.calls.map(toMessage).join('\n - ')
        return {
          pass: false,
          message: () =>
            `expected "${received}" to have been warned.\n\nActual messages:\n\n - ${msgs}`,
        }
      }
    },

    toHaveBeenWarnedLast(received: string | RegExp) {
      asserted.set(received.toString(), received)
      if (warn.mock.calls.length === 0) {
        return {
          pass: false,
          message: () => 'expected console.warn to have been called.',
        }
      }
      const lastCall = toMessage(warn.mock.calls.at(-1)!)
      const passed =
        typeof received === 'string'
          ? lastCall.indexOf(received) > -1
          : received.test(lastCall)
      if (passed) {
        return {
          pass: true,
          message: () => `expected "${received}" not to have been warned last.`,
        }
      } else {
        const msgs = warn.mock.calls.map(toMessage).join('\n - ')
        return {
          pass: false,
          message: () =>
            `expected "${received}" to have been warned last.\n\nActual messages:\n\n - ${msgs}`,
        }
      }
    },

    toHaveBeenWarnedTimes(received: string | RegExp, n: number) {
      asserted.set(received.toString(), received)
      let found = 0
      warn.mock.calls.forEach(args => {
        const isFound =
          typeof received === 'string'
            ? toMessage(args).indexOf(received) > -1
            : received.test(toMessage(args))
        if (isFound) {
          found++
        }
      })

      if (found === n) {
        return {
          pass: true,
          message: () =>
            `expected "${received}" to have been warned ${n} times.`,
        }
      } else {
        return {
          pass: false,
          message: () =>
            `expected "${received}" to have been warned ${n} times but got ${found}.`,
        }
      }
    },
  })

  let warn: MockInstance
  const asserted = new Map<string, string | RegExp>()

  beforeEach(() => {
    asserted.clear()
    warn = vi.spyOn(console, 'warn')
    warn.mockImplementation(() => {})
  })

  afterEach(() => {
    const assertedArray = Array.from(asserted)
    const nonAssertedWarnings = warn.mock.calls
      .map(toMessage)
      .filter(received => {
        return !assertedArray.some(([_key, assertedMsg]) => {
          return typeof assertedMsg === 'string'
            ? received.indexOf(assertedMsg) > -1
            : assertedMsg.test(received)
        })
      })
    warn.mockRestore()
    if (nonAssertedWarnings.length) {
      nonAssertedWarnings.forEach(warning => {
        console.warn(warning)
      })
      throw new Error(`test case threw unexpected warnings.`)
    }
  })
}

interface CustomMatchers<R = unknown> {
  toHaveBeenWarned(): R
  toHaveBeenWarnedLast(): R
  toHaveBeenWarnedTimes(n: number): R
}

declare module 'vitest' {
  interface Assertion<
    R extends void | Promise<void> = void,
    T = unknown,
  > extends CustomMatchers<R> {}
  interface AsymmetricMatchersContaining extends CustomMatchers {}
}
