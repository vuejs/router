import { createElement, useContext, type ComponentType } from 'react'
import type { EXPERIMENTAL_RouteRecordNormalized } from 'vue-router/experimental'
import { MatchedRecordContext, ViewDepthContext } from './context'
import { useRoute } from './useRoute'

/**
 * Renders the component of the matched record at the current depth.
 */
export function RouterView({ name = 'default' }: { name?: string }) {
  const route = useRoute()
  let depth = useContext(ViewDepthContext)
  const matched =
    route.matched as unknown as EXPERIMENTAL_RouteRecordNormalized[]

  // records without components (e.g. groups) do not render a view
  while (matched[depth] && !matched[depth].components) depth++
  const record = matched[depth]
  const Component = record?.components?.[name] as ComponentType<any> | undefined

  if (!record || !Component) return null

  // lazy components are resolved by the router before the navigation ends
  if (typeof Component === 'function' && !('displayName' in Component)) {
    throw new Error(
      `Route component "${name}" at depth ${depth} is not resolved. Mark it with defineRouteComponent().`
    )
  }

  const props =
    typeof record.props?.[name] === 'function'
      ? record.props[name](route as any)
      : record.props?.[name] === true
        ? route.params
        : record.props?.[name] || {}

  return (
    <ViewDepthContext value={depth + 1}>
      <MatchedRecordContext value={record}>
        {createElement(Component, {
          ...props,
          key: record.name ? String(record.name) : depth,
        })}
      </MatchedRecordContext>
    </ViewDepthContext>
  )
}
