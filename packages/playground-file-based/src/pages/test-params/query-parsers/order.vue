<script setup lang="ts">
import { useRoute } from 'vue-router'

// the last declaration wins: the `q-tab` parser replaces the `tab` param
definePage({
  params: {
    query: {
      tab: 'string',
      $parsers: ['q-tab'],
    },
  },
})

const route = useRoute('/test-params/query-parsers/order')
</script>

<template>
  <h2>Declaration order</h2>
  <p>
    Declares <code>{ tab: 'string', $parsers: ['q-tab'] }</code>. Move
    <code>$parsers</code> before <code>tab</code> to make the query param win.
  </p>
  <pre>tab: {{ route.params.tab }}</pre>
  <RouterLink to="/test-params/query-parsers">Back</RouterLink>
</template>
