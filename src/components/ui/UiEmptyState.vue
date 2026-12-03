<script setup lang="ts">
withDefaults(defineProps<{
  text: string
  /** 卡片内部等紧凑场景：只缩短竖向留白，字体与颜色不变 */
  compact?: boolean
}>(), {
  compact: false,
})
</script>

<template>
  <p class="empty" :class="compact && 'empty--compact'">
    {{ text }}
  </p>
</template>

<style scoped>
.empty {
  padding: 3rem 0;
  text-align: center;
  font-size: var(--text-copy);
  color: var(--c-text-faint);
}

.empty--compact {
  padding: 1.5rem 0;
}
</style>
