import { relative } from 'pathe'
import type { VueLanguagePlugin } from '@vue/language-core'
import { replaceSourceRange, toString } from '../utils/codes'
import { augmentVlsCtx } from '../utils/augment-vls-ctx'
import { createTypedRouter } from '../utils/typed-router'

/*
  Future ideas:
  - Enhance typing of `onBeforeRouteUpdate() to and from parameters
  - Enhance typing of `onBeforeRouteLeave() from parameter
  - Enhance typing of `<RouterView>`
    - Typed `name` attribute for named views
    - Typed `route` slot prop when using `<RouterView v-slot="{route}">`
  - (low priority) Enhance typing of `to` route in `beforeEnter` route guards defined in `definePage`
*/

const plugin: VueLanguagePlugin<{ options?: { rootDir?: string } }> = ({
  compilerOptions,
  modules: { typescript: ts },
  config: { options },
}) => {
  // Prioritize plugin options over tsconfig
  const rootDir = options?.rootDir ?? compilerOptions.rootDir

  // Warn if no rootDir specified
  if (!rootDir) {
    console.warn(
      '[vue-router] No rootDir specified. Set it in the Volar plugin options or tsconfig compilerOptions.rootDir for proper typed routes.'
    )
  }

  const RE = {
    DOLLAR_ROUTE: {
      /**
       * When using `$route` in a template, it is referred
       * to as `__VLS_ctx.$route` in the virtual file.
       */
      VLS_CTX: /\b__VLS_ctx.\$route\b/g,
    },
  }

  return {
    version: 2.1,
    resolveEmbeddedCode(fileName, sfc, embeddedCode) {
      if (!embeddedCode.id.startsWith('script_')) {
        return
      }

      // TODO: Do we want to apply this to EVERY .vue file or only to components that the user wrote themselves?

      // NOTE: this might not work if different from the root passed to VueRouter unplugin
      const relativeFilePath = rootDir ? relative(rootDir, fileName) : fileName

      const router = createTypedRouter(ts, relativeFilePath)
      const { scriptSetup } = sfc
      if (scriptSetup) {
        const insert = (offset: number, code: string) =>
          replaceSourceRange(
            embeddedCode.content,
            scriptSetup.name,
            offset,
            offset,
            code
          )
        router.rewrite(
          scriptSetup,
          { insertBefore: insert, insertAfter: insert },
          'volar'
        )
      }

      const contentStr = toString(embeddedCode.content)

      const vlsCtxAugmentations: string[] = []

      // Augment `__VLS_ctx.$route` to override the typings of `$route` in template blocks
      if (contentStr.match(RE.DOLLAR_ROUTE.VLS_CTX)) {
        vlsCtxAugmentations.push(`{} as { $route: ${router.routeType} }`)
      }

      // We can try augmenting the types for `RouterView` below.
      // if (contentStr.includes(`__VLS_WithComponent<'RouterView', __VLS_LocalComponents`)) {
      //   vlsCtxAugmentations.push(`RouterView: 'test';`)
      // }

      if (vlsCtxAugmentations.length) {
        augmentVlsCtx(embeddedCode.content, vlsCtxAugmentations)
      }
    },
  }
}

export default plugin
