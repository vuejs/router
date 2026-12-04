import { useMemo, type AnchorHTMLAttributes, type MouseEvent } from 'react'
import type {
  RouteLocationRaw,
  RouteParamsGeneric,
  RouteParamValue,
} from 'vue-router'
import type { EXPERIMENTAL_RouteRecordNormalized } from 'vue-router/experimental'
import { useRouter } from './context'
import { useRoute } from './useRoute'

type Record_ = EXPERIMENTAL_RouteRecordNormalized
type ParamValue = RouteParamValue | readonly RouteParamValue[] | undefined

const orig = (r: Record_ | undefined) => r && (r.aliasOf || r)

const indexOfRecord = (matched: Record_[], record: Record_) =>
  matched.findIndex(r => orig(r) === orig(record))

function sameParamValue(a: ParamValue, b: ParamValue): boolean {
  const aa = Array.isArray(a) ? a : [a]
  const bb = Array.isArray(b) ? b : [b]
  return (
    aa.length === bb.length && aa.every((v, i) => String(v) === String(bb[i]))
  )
}

function includesParams(outer: RouteParamsGeneric, inner: RouteParamsGeneric) {
  return Object.keys(inner).every(key => sameParamValue(inner[key], outer[key]))
}

function sameParams(a: RouteParamsGeneric, b: RouteParamsGeneric) {
  return Object.keys(a).length === Object.keys(b).length && includesParams(a, b)
}

/**
 * React version of `useLink()`.
 */
export function useLink({
  to,
  replace,
}: {
  to: RouteLocationRaw
  replace?: boolean
}) {
  const router = useRouter()
  const current = useRoute()
  // `to` objects are often inline: compare them by value
  const toKey = typeof to === 'string' ? to : JSON.stringify(to)
  // the resolved route depends on the current route for relative locations
  const route = useMemo(
    () => router.resolve(to as any),
    [router, toKey, current]
  )

  // 0: inactive, 1: active, 2: exact active
  const matched = route.matched as unknown as Record_[]
  const currentMatched = current.matched as unknown as Record_[]
  const record = matched.at(-1)
  let state = 0
  if (record) {
    let i = indexOfRecord(currentMatched, record)
    const parent = matched.at(-2)
    if (
      i < 0 &&
      parent &&
      orig(record)!.path === orig(parent)!.path &&
      orig(currentMatched.at(-1))?.path !== orig(parent)!.path
    ) {
      i = indexOfRecord(currentMatched, parent)
    }
    if (i >= 0 && includesParams(current.params, route.params)) {
      state =
        i === currentMatched.length - 1 &&
        sameParams(current.params, route.params)
          ? 2
          : 1
    }
  }

  function navigate(e?: MouseEvent) {
    if (e && !guardEvent(e)) return Promise.resolve()
    return replace ? router.replace(route as any) : router.push(route as any)
  }

  return {
    route,
    href: route.href,
    isActive: state > 0,
    isExactActive: state > 1,
    navigate,
  }
}

function guardEvent(e: MouseEvent) {
  // let the browser handle new tabs, downloads, etc
  if (e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return false
  if (e.defaultPrevented) return false
  if (e.button !== undefined && e.button !== 0) return false
  const target = e.currentTarget.getAttribute?.('target')
  if (target && /\b_blank\b/i.test(target)) return false
  e.preventDefault()
  return true
}

export interface RouterLinkProps extends Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'href'
> {
  to: RouteLocationRaw
  replace?: boolean
  activeClassName?: string
  exactActiveClassName?: string
}

export function RouterLink({
  to,
  replace,
  activeClassName = 'router-link-active',
  exactActiveClassName = 'router-link-exact-active',
  className,
  onClick,
  children,
  ...attrs
}: RouterLinkProps) {
  const { href, isActive, isExactActive, navigate } = useLink({ to, replace })
  const classes = [
    className,
    isActive && activeClassName,
    isExactActive && exactActiveClassName,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <a
      {...attrs}
      href={href}
      className={classes || undefined}
      aria-current={isExactActive ? 'page' : undefined}
      onClick={e => {
        onClick?.(e)
        navigate(e)
      }}
    >
      {children}
    </a>
  )
}
