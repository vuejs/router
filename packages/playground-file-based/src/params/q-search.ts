import { defineQueryParser } from 'vue-router/experimental'

// reads ?q=...&tag=a&tag=b into q and tags
export const parser = defineQueryParser({
  get: query => ({ q: query.q?.[0] ?? '', tags: query.tag ?? [] }),
  set: ({ q, tags }: { q?: string; tags?: string[] }) => ({
    q: q || undefined,
    tag: tags,
  }),
})
