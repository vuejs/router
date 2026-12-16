import { relative, resolve } from 'pathe'
import type ts from 'typescript'
import {
  createTypedRouter,
  type ScriptSetup,
  type ScriptWriter,
} from '../volar/utils/typed-router'

interface CodegenFile {
  ts: typeof ts
  fileName: string
  ir: { scriptSetup?: ScriptSetup }
}

interface CodegenContext {
  projectDirectory: string
  config: { options?: { rootDir?: string } }
}

export function codegen(
  { ts, fileName, ir }: CodegenFile,
  { projectDirectory, config: { options } }: CodegenContext
) {
  const rootDir = resolve(projectDirectory, options?.rootDir ?? '.')
  const router = createTypedRouter(ts, relative(rootDir, fileName))
  let inferredProps: string | undefined

  return {
    rewrite({ scriptSetup }: { scriptSetup?: ScriptWriter }) {
      if (ir.scriptSetup && scriptSetup) {
        inferredProps = router.rewrite(
          ir.scriptSetup,
          scriptSetup,
          'content-mapper'
        )
      }
    },
    templateContext: () => [`{ $route: ${router.routeType} }`],
    // The mapper reads component props from the original defineProps() call.
    props: () => (inferredProps ? [{ type: inferredProps }] : []),
  }
}
