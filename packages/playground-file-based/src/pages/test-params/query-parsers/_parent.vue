<script setup lang="ts">
import { useRoute } from 'vue-router'

// child pages get `q` and `tags`
definePage({
  params: { query: { $parsers: ['q-search'] } },
})

const route = useRoute()
</script>

<template>
  <h1>Query parsers</h1>
  <p><code>_parent.vue</code> declares <code>$parsers: ['q-search']</code>.</p>
  <pre>route.params: {{ route.params }}</pre>
  <pre>route.query: {{ route.query }}</pre>
  <RouterView />
</template>
