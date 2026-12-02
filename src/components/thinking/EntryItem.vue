<script setup lang="ts">
import type { ThinkingEntry } from '~/types'
import { computed } from 'vue'
import { renderMarkdown } from '~/logic/markdown'
import RefCard from './RefCard.vue'

const props = defineProps<{
  entry: ThinkingEntry
  index?: number
}>()

const html = computed(() => (props.entry.text ? renderMarkdown(props.entry.text) : ''))

/** 时间拆成「年 / 月日 / 时刻」三块，左栏窄，正文才放得开 */
const stamp = computed(() => {
  const [year, month, day] = props.entry.timestamp.slice(0, 10).split('-').map(Number)
  return {
    year: String(year),
    date: `${month}月${day}日`,
    time: props.entry.time,
  }
})
</script>

<template>
  <article
    class="entry"
    slide-enter
    :style="{ '--enter-stage': index ?? 0, '--enter-step': '40ms' }"
  >
    <div class="entry-rail">
      <time class="entry-time" :datetime="entry.timestamp">
        <span class="entry-year">{{ stamp.year }}</span>
        <span class="entry-date">{{ stamp.date }}</span>
        <span v-if="stamp.time" class="entry-clock">{{ stamp.time }}</span>
      </time>
    </div>

    <div class="entry-main">
      <!-- 正文是运行时渲染的 markdown（见 logic/markdown.ts），已关掉原始 HTML -->
      <div v-if="html" class="entry-text" v-html="html" />
      <RefCard v-for="ref in entry.refs ?? []" :key="ref.url" :item="ref" />
    </div>
  </article>
</template>

<style scoped>
/* 一条一条排开：左栏固定宽度的日期，右栏正文，中间靠对齐线连起来 */
.entry {
  --uno: grid gap-x-5 py-7;

  grid-template-columns: 5.5rem minmax(0, 1fr);
}

.entry + .entry {
  --uno: border-t border-[var(--c-hairline)];
}

.entry-rail {
  --uno: pt-0.5 pr-1 text-right;
}

.entry-time {
  --uno: tabular-nums flex flex-col items-end gap-0.5;
}

.entry-year {
  font-size: var(--text-caption);
  color: var(--c-text-faint);
  letter-spacing: 0.04em;
}

.entry-date {
  font-size: var(--text-label);
  color: var(--c-text-muted);
}

.entry-clock {
  --uno: tabular-nums;

  font-size: var(--text-caption);
  color: var(--c-text-faint);
}

.entry-main {
  --uno: flex min-w-0 flex-col gap-3;
}

/* 窄屏没有左栏可用，日期就顶在正文上方，后面拖一条线把这一条框出来 */
@media (max-width: 639px) {
  .entry {
    --uno: flex flex-col gap-2 py-6;
  }

  /* 分隔交给日期后面那条线，别再叠一层上边框 */
  .entry + .entry {
    --uno: border-t-0;
  }

  .entry-rail {
    --uno: block w-full text-left;
  }

  .entry-time {
    --uno: flex-row items-center gap-1.5;
  }

  /* 横排时年份要跟着走，补个「年」字才不会读成「2026 11月6日」 */
  .entry-year {
    --uno: inline;
  }

  .entry-year::after {
    content: '年';
  }

  /* 日期右侧拉满的发丝线：这一条到哪结束一眼可见 */
  .entry-time::after {
    content: '';
    flex: 1;
    height: 1px;
    margin-left: 0.25rem;
    background-color: var(--c-hairline);
  }
}

.entry-text {
  --uno: leading-7;

  font-size: var(--text-body);
  color: var(--c-text);
  overflow-wrap: anywhere;
}

.entry-text :deep(p) {
  --uno: m-0;
}

.entry-text :deep(p + p) {
  --uno: mt-3;
}

.entry-text :deep(a) {
  --uno: underline underline-offset-2 decoration-[var(--c-border)];
}

.entry-text :deep(a:hover) {
  text-decoration-color: currentColor;
}

.entry-text :deep(code) {
  --uno: font-mono text-[0.85em] px-1 py-0.5 rounded bg-[var(--c-fill)];
}

.entry-text :deep(pre) {
  --uno: my-3 p-3 rounded bg-[var(--c-paper)] overflow-x-auto text-sm;
}

.entry-text :deep(ul),
.entry-text :deep(ol) {
  --uno: my-2 pl-5;
}

.entry-text :deep(ul) {
  --uno: list-disc;
}

.entry-text :deep(ol) {
  --uno: list-decimal;
}

.entry-text :deep(blockquote) {
  --uno: my-3 pl-3 border-l-2 border-[var(--c-accent)];

  color: var(--c-text-muted);
}
</style>
