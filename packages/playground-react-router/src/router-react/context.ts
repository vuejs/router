import { createContext, useContext } from 'react'
import type {
  EXPERIMENTAL_Router,
  EXPERIMENTAL_RouteRecordNormalized,
} from 'vue-router/experimental'

export const RouterContext = createContext<EXPERIMENTAL_Router | null>(null)

// index in `route.matched` for the next RouterView
export const ViewDepthContext = createContext(0)

// record rendered by the closest RouterView
export const MatchedRecordContext =
  createContext<EXPERIMENTAL_RouteRecordNormalized | null>(null)

export function useRouter(): EXPERIMENTAL_Router {
  const router = useContext(RouterContext)
  if (!router) {
    throw new Error('useRouter() must be used inside <RouterProvider>')
  }
  return router
}
