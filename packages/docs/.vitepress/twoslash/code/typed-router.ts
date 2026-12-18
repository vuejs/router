/* prettier-ignore */
import type { RouteRecordInfo } from 'vue-router'

declare module 'vue-router' {
  interface TypesConfig {
    ParamParsers: never
    RouteNamedMap: import('vue-router/auto-routes').RouteNamedMap
    _RouteFileInfoMap: import('vue-router/auto-routes')._RouteFileInfoMap
  }
}

declare module 'vue-router/auto-routes' {
  export interface RouteNamedMap {
    '/': RouteRecordInfo<
      '/',
      '/',
      Record<never, never>,
      Record<never, never>,
      never
    >
    '/books/[id]': RouteRecordInfo<
      '/books/[id]',
      '/books/:id',
      { id: string },
      { id: string },
      never
    >
    '/users': RouteRecordInfo<
      '/users',
      '/users',
      Record<never, never>,
      Record<never, never>,
      never
    >
    '/users/[id]': RouteRecordInfo<
      '/users/[id]',
      '/users/:id',
      { id: string | number },
      { id: string },
      '/users/[id]/edit'
    >
    '/users/[id]/edit': RouteRecordInfo<
      '/users/[id]/edit',
      '/users/:id/edit',
      { id: string | number },
      { id: string },
      never
    >
    '/users/[id=int]': RouteRecordInfo<
      '/users/[id=int]',
      '/users/:id',
      { id: number },
      { id: number },
      never
    >
    '/[projectId]/issues': RouteRecordInfo<
      '/[projectId]/issues',
      '/:projectId/issues',
      { projectId: string | number },
      { projectId: string },
      never
    >
  }

  export type _RouteNamesForFilePath<FilePath extends string> =
    _RouteFileInfoMap extends Record<FilePath, infer Info>
      ? Info['routes']
      : keyof RouteNamedMap
}
