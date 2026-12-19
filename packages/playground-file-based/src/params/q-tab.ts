import { defineQueryParser } from 'vue-router/experimental'

// gives a `tab` param to show which declaration wins
export const parser = defineQueryParser({
  get: query => ({ tab: `from q-tab: ${query.tab?.[0] ?? '(none)'}` }),
  set: ({ tab }: { tab?: string }) => ({ tab }),
})
