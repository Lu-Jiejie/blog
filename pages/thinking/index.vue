<script setup lang="ts">
import { useHead } from '@unhead/vue'
import entries from 'virtual:thinking'

useHead({
  title: '随想 - Lu Jiejie',
  meta: [
    {
      name: 'description',
      content: '鹿解解的随想：我思故我在。',
    },
  ],
})
</script>

<template>
  <!-- 标题块与 PageLayout 保持一致 -->
  <div class="prose" max-w-[var(--prose-max-width)] m-auto mb-6 text-center>
    <h1 text-4xl>
      随想
    </h1>
    <!-- 和 PageLayout 里的 frontmatter description 一致：把 .prose p 的 margin-top 压回去 -->
    <p class="intro" m="t--4!">
      我思故我在。
    </p>
  </div>

  <!-- 随想在构建时就编译进页面了，不存在「加载中」这一态 -->
  <div class="list-wrap">
    <p v-if="!entries.length" py-12 text-center text-[var(--c-text-faint)]>
      还没写什么。
    </p>

    <template v-else>
      <EntryItem
        v-for="(entry, idx) in entries"
        :key="entry.timestamp"
        :entry="entry"
        :index="idx"
      />
    </template>
  </div>
</template>

<style scoped>
.list-wrap {
  --uno: max-w-[var(--prose-max-width)] m-auto p-b-8;
}

/* 与 PageLayout 的 frontmatter description 完全一致：斜体、淡一档、负 margin-top 抵消 .prose p 的上间距 */
.intro {
  --uno: italic;

  color: var(--c-text-muted);
}
</style>
