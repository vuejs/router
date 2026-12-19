<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'

definePage({
  params: { query: { $parsers: ['q-filters'] } },
})

const route = useRoute('/test-params/query-parsers/filters')
const router = useRouter()

function update(params: Partial<typeof route.params>) {
  router.push({ params })
}

function toggleColor(color: 'red' | 'green' | 'blue') {
  const { colors } = route.params
  update({
    colors: colors.includes(color)
      ? colors.filter(c => c !== color)
      : [...colors, color],
  })
}
</script>

<template>
  <h2>Zod with <code>.catch()</code></h2>
  <p>
    <code>q-filters</code> uses <code>.catch()</code> on each field: an invalid
    value falls back instead of not matching the route. Compare with
    <code>q-sort</code> on the previous page, where <code>?sort=size</code>
    does not match.
  </p>

  <div class="actions">
    <button @click="update({ min: route.params.min + 10 })">min +10</button>
    <button @click="update({ max: (route.params.max ?? 0) + 50 })">
      max +50
    </button>
    <button @click="update({ max: undefined })">clear max</button>
    <button
      v-for="color in ['red', 'green', 'blue'] as const"
      :key="color"
      @click="toggleColor(color)"
    >
      toggle {{ color }}
    </button>
  </div>

  <ul>
    <li>
      <RouterLink
        to="/test-params/query-parsers/filters?min=10&max=100&colors=red&colors=blue"
      >
        ?min=10&amp;max=100&amp;colors=red&amp;colors=blue
      </RouterLink>
    </li>
    <li>
      <RouterLink
        to="/test-params/query-parsers/filters?min=oops&max=-1&colors=pink"
      >
        ?min=oops&amp;max=-1&amp;colors=pink (invalid: falls back)
      </RouterLink>
    </li>
    <li><RouterLink to="/test-params/query-parsers">Back</RouterLink></li>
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
