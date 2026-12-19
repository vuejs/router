import { z } from 'zod'
import { defineQueryParser } from 'vue-router/experimental'

// an invalid ?sort or ?dir makes the route not match
export const parser = defineQueryParser({
  get: z.object({
    sort: z
      .tuple([z.enum(['date', 'name'])])
      .transform(([sort]) => sort)
      .default('date'),
    dir: z
      .tuple([z.enum(['asc', 'desc'])])
      .transform(([dir]) => dir)
      .default('desc'),
  }),
  set: ({ sort, dir }: { sort?: 'date' | 'name'; dir?: 'asc' | 'desc' }) => ({
    sort,
    dir,
  }),
})
