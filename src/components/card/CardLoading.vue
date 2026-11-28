<template>
  <!-- 占位高度按文件的 min-height 换，避免从矮条直接涨成整块 -->
  <div class="card-loading">
    <span class="card-loading-text">载入中…</span>
  </div>
</template>

<style scoped>
.card-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 20rem;
  border-radius: 0.375rem;
  background-color: var(--c-paper);
  border: 1px solid var(--c-hairline);
  animation: card-loading-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

.card-loading-text {
  font-family: var(--font-serif);
  font-size: 0.875rem;
  letter-spacing: 0.1em;
  color: var(--c-text-muted);
}

@keyframes card-loading-pulse {
  50% {
    opacity: 0.5;
  }
}
</style>
