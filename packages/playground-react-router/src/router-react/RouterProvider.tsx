import { useEffect, type ReactNode } from 'react'
import { START_LOCATION } from 'vue-router'
import type { EXPERIMENTAL_Router } from 'vue-router/experimental'
import { RouterContext } from './context'

// StrictMode runs effects twice: start each router only once
const started = new WeakSet<EXPERIMENTAL_Router>()

/**
 * Provides the router to React. Replaces `app.use(router)`: it starts the
 * initial navigation, which then sets up the history listeners.
 */
export function RouterProvider({
  router,
  children,
}: {
  router: EXPERIMENTAL_Router
  children?: ReactNode
}) {
  useEffect(() => {
    if (!started.has(router) && router.currentRoute.value === START_LOCATION) {
      started.add(router)
      router.push(router.options.history.location).catch(err => {
        console.warn('Unexpected error on initial navigation:', err)
      })
    }
  }, [router])

  return <RouterContext value={router}>{children}</RouterContext>
}
