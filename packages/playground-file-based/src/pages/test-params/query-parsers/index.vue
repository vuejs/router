<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'

definePage({
  params: {
    query: {
      $parsers: ['q-sort'],
      page: { parser: 'int', default: 1 },
    },
  },
})

const route = useRoute('/test-params/query-parsers/')
const router = useRouter()

// a relative location keeps the other params and query keys
function update(params: Partial<typeof route.params>) {
  router.push({ params })
}
</script>

<template>
  <h2>Page</h2>
  <p>
    Declares <code>$parsers: ['q-sort']</code> (Zod) and a
    <code>page</code> query param. It also gets <code>q</code> and
    <code>tags</code> from the parent.
  </p>

  <div class="actions">
    <button @click="update({ q: 'vue' })">q = vue</button>
    <button @click="update({ q: '' })">clear q</button>
    <button
      @click="
        update({
          tags: [...route.params.tags, `t${route.params.tags.length + 1}`],
        })
      "
    >
      add tag
    </button>
    <button @click="update({ tags: [] })">clear tags</button>
    <button
      @click="update({ sort: route.params.sort === 'date' ? 'name' : 'date' })"
    >
      toggle sort
    </button>
    <button
      @click="update({ dir: route.params.dir === 'asc' ? 'desc' : 'asc' })"
    >
      toggle dir
    </button>
    <button @click="update({ page: route.params.page + 1 })">page +1</button>
  </div>

  <ul>
    <li>
      <RouterLink
        to="/test-params/query-parsers?q=router&tag=a&tag=b&sort=name&dir=asc&page=2&other=kept"
      >
        ?q=router&amp;tag=a&amp;tag=b&amp;sort=name&amp;dir=asc&amp;page=2&amp;other=kept
      </RouterLink>
    </li>
    <li>
      <RouterLink to="/test-params/query-parsers?sort=size">
        ?sort=size (invalid: no match)
      </RouterLink>
    </li>
    <li>
      <RouterLink to="/test-params/query-parsers/order?tab=x">
        Declaration order
      </RouterLink>
    </li>
  </ul>
</template>

<style scoped>
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 0.75rem 0;
}
</style>
