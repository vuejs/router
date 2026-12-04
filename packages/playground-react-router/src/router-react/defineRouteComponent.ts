import type { ComponentType } from 'react'

/**
 * Marks a React component as a route component. The router calls any route
 * component without `displayName` (or `props`) as a lazy loader, and a
 * React function component is a plain function.
 */
export function defineRouteComponent<C extends ComponentType<any>>(
  component: C
): C {
  if (!('displayName' in component)) {
    component.displayName = component.name || 'RouteComponent'
  }
  return component
}

/**
 * Lazy loads a route component: `lazy(() => import('./pages/About'))`.
 */
export function lazy<C extends ComponentType<any>>(
  loader: () => Promise<{ default: C }>
): () => Promise<C> {
  return () => loader().then(mod => defineRouteComponent(mod.default))
}
