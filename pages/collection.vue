<script setup lang="ts">
import { useHead } from '@unhead/vue'
import { getCollection } from '~/data/readers/collection'

useHead({
  title: '收藏 - Lu Jiejie',
  meta: [
    {
      name: 'description',
      content: 'Lu Jiejie 的收藏',
    },
  ],
})

const collection = getCollection()

const contents = [
  '这里收录了那些曾打动我的作品——为记忆，为分享，也为共鸣的喜悦。',
  '呈现于此的，只是旅途中陪伴我的众多作品之一角。',
]
</script>

<template>
  <div class="prose" m-auto mb-8>
    <h1>收藏</h1>
  </div>
  <div class="prose" m-auto>
    <p v-for="(c, cidx) in contents" :key="cidx" v-html="c" />
  </div>

  <!-- 表格样式全部挂在 .prose 下（prose.css 的 table/tr/td 规则 + ListCollection 自己的
       .prose .list-collection td），所以这里必须再包一层 -->
  <div class="list-wrap">
    <div class="prose">
      <ListCollection :collection="collection" variant="underline" />
    </div>
  </div>
</template>

<style scoped>
.list-wrap {
  --uno: max-w-[var(--prose-max-width)] m-auto p-b-8;
}
</style>
