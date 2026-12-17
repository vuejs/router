import type { Code } from '@vue/language-core'

export function toString(codes: Code[]): string {
  return codes.map(code => (typeof code === 'string' ? code : code[0])).join('')
}

export function replaceSourceRange(
  codes: Code[],
  source: string | undefined,
  start: number,
  end: number,
  text: string
): boolean {
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i]!
    if (
      typeof code === 'string' ||
      code[1] !== source ||
      start < code[2] ||
      end > code[2] + code[0].length ||
      start > end
    ) {
      continue
    }

    const relStart = start - code[2]
    const relEnd = end - code[2]
    const replacement: Code[] = []
    if (relStart > 0) {
      replacement.push([code[0].slice(0, relStart), code[1], code[2], code[3]])
    }
    if (text) {
      replacement.push(text)
    }
    if (relEnd < code[0].length) {
      replacement.push([
        code[0].slice(relEnd),
        code[1],
        code[2] + relEnd,
        code[3],
      ])
    }
    codes.splice(i, 1, ...replacement)
    return true
  }
  return false
}
