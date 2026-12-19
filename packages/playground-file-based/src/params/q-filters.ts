import { z } from 'zod'
import { defineQueryParser } from 'vue-router/experimental'

const one = <T extends z.ZodType>(schema: T) =>
  z.tuple([schema]).transform(([value]) => value)

// catch() falls back instead of not matching the route
export const parser = defineQueryParser({
  get: z.object({
    min: one(z.coerce.number().int().min(0)).catch(0),
    max: one(z.coerce.number().int().min(0)).optional().catch(undefined),
    colors: z.array(z.enum(['red', 'green', 'blue'])).catch([]),
  }),
  set: ({
    min,
    max,
    colors,
  }: {
    min?: number
    max?: number
    colors?: Array<'red' | 'green' | 'blue'>
  }) => ({
    min: min ? String(min) : undefined,
    max: max == null ? undefined : String(max),
    colors,
  }),
})
