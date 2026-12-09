/**
 * Score of a path used to rank routes. One entry per segment, one number per
 * sub segment (e.g. `/prefix-:id` has two).
 */
export type PathScore = number[][]

/**
 * Parts of a path as passed to `MatcherPatternPathDynamic`: strings are static
 * parts, `1` are params, `2` are params with a custom regexp, `0` are splat
 * params, and arrays are segments with multiple sub segments.
 */
export type PathParts = ReadonlyArray<
  string | number | ReadonlyArray<string | number>
>

/**
 * Minimal param options needed to compute a score, in order of appearance:
 * `[parser, repeatable, optional]` like `MatcherPatternPathDynamic_ParamOptions`.
 */
export type PathScoreParamOptions = readonly [
  parser?: unknown,
  repeatable?: boolean,
  optional?: boolean,
]

/**
 * Scores of the sub segments of a path. Shared with the codegen.
 *
 * @internal
 */
export const enum Score {
  Static = 300,
  Param = 80,
  CustomRegExp = 10,
  // below CustomRegExp so `/:id(\\d+)?` ranks before `/:id`
  Optional = 8,
  // above CustomRegExp like the classic router: `/:id` ranks before
  // `/:ids(\\d+)+`. Either order can be argued, but routes that both match
  // the same path are a design issue of the app
  Repeatable = 20,
  Splat = 500,
}

/**
 * Computes the score of a path. Must rank like the codegen
 * (`subSegmentsToScore()`) so runtime records rank like generated ones.
 *
 * @param pathParts - parts of the path
 * @param params - param options in the order they appear in the path
 */
export function getPathScore(
  pathParts: PathParts,
  params: readonly PathScoreParamOptions[]
): PathScore {
  let paramIndex = 0
  const partScore = (part: string | number): number => {
    if (typeof part === 'string') return Score.Static
    const [, repeatable, optional] = params[paramIndex++] || []
    return (
      Score.Param +
      (part > 1 ? Score.CustomRegExp : 0) -
      (part
        ? (optional ? Score.Optional : 0) + (repeatable ? Score.Repeatable : 0)
        : Score.Splat)
    )
  }

  return pathParts.length
    ? pathParts.map(part =>
        typeof part === 'object' ? part.map(partScore) : [partScore(part)]
      )
    : // the root path `/` is a static segment
      [[Score.Static]]
}

function compareSegmentScore(a: number[], b: number[]): number {
  let i = 0
  while (i < a.length && i < b.length) {
    const diff = b[i] - a[i]
    if (diff) return diff
    i++
  }

  // a shorter fully static segment sorts first, otherwise the longer one does
  if (a.length < b.length) {
    return a.length === 1 && a[0] === Score.Static ? -1 : 1
  } else if (a.length > b.length) {
    return b.length === 1 && b[0] === Score.Static ? 1 : -1
  }

  return 0
}

/**
 * Compares two path scores, e.g. the `score` returned by
 * `compileFilePathMatcher()`. Use it with `Array.prototype.sort()` to order
 * the records given to `createFixedResolver()`.
 *
 * @param a - score of the first path
 * @param b - score of the second path
 * @returns `< 0` if `a` must be matched first, `> 0` if `b` must be matched
 * first, `0` if they have the same priority
 */
export function comparePathScore(a: PathScore, b: PathScore): number {
  let i = 0
  while (i < a.length && i < b.length) {
    const comp = compareSegmentScore(a[i], b[i])
    if (comp) return comp
    i++
  }

  // the end of a path ranks after a static segment, before a dynamic one
  if (i < a.length) return a[i][0] === Score.Static ? -1 : 1
  if (i < b.length) return b[i][0] === Score.Static ? 1 : -1
  return 0
}
