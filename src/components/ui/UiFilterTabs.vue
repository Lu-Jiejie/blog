<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{
  tabs: { key: string, label: string }[]
  active: string
}>()

const emit = defineEmits<{ select: [key: string] }>()

const buttons = ref<HTMLButtonElement[]>([])
const indicator = ref({ left: 0, width: 0, ready: false })

// 下划线量文字本身，不量标签盒，否则左右留白会让横线比字宽一截
function measure() {
  const index = props.tabs.findIndex(tab => tab.key === props.active)
  const button = buttons.value[index]
  const label = button?.querySelector<HTMLElement>('.tab-label')
  // 没有命中的栏（未筛选状态）就把下划线收起来
  if (!button || !label) {
    indicator.value = { left: 0, width: 0, ready: false }
    return
  }

  indicator.value = {
    left: button.offsetLeft + label.offsetLeft,
    width: label.offsetWidth,
    ready: true,
  }
}

watch(() => [props.active, props.tabs], () => nextTick(measure), { deep: true })

onMounted(() => {
  measure()
  window.addEventListener('resize', measure)
  document.fonts?.ready.then(measure)
})

onBeforeUnmount(() => window.removeEventListener('resize', measure))
</script>

<template>
  <div class="tabs">
    <span
      aria-hidden="true"
      class="tabs-indicator"
      :class="indicator.ready && 'is-ready'"
      :style="{ transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` }"
    />
    <button
      v-for="tab in tabs"
      :key="tab.key"
      ref="buttons"
      type="button"
      class="tab"
      :class="tab.key === active && 'is-active'"
      @click="emit('select', tab.key)"
    >
      <span class="tab-label">{{ tab.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.tabs {
  position: relative;
  display: flex;
  gap: 0.5rem;
  width: fit-content;
  margin-left: auto;
}

.tab {
  position: relative;
  z-index: 1;
  padding: 0.25rem 0.625rem;
  border: none;
  background: transparent;
  font: inherit;
  color: var(--c-text-muted);
  cursor: pointer;
  transition: color 0.28s ease;
}

.tab:hover {
  color: var(--c-text);
}

.tab.is-active {
  color: var(--c-accent);
}

.tab:last-child {
  padding-right: 0;
}

.tabs-indicator {
  position: absolute;
  left: 0;
  bottom: 0.25rem;
  height: 2px;
  border-radius: 999px;
  background-color: var(--c-accent);
  opacity: 0;
  transition:
    transform 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    width 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.2s ease;
}

.tabs-indicator.is-ready {
  opacity: 1;
}
</style>
