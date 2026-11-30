<script setup lang="ts">
import type { Projects } from '~/data/projects'
import { computed } from 'vue'
import { isDark } from '~/logic'

const props = defineProps<{
  projects: Projects
}>()

const groups = computed(() => Object.entries(props.projects))
</script>

<template>
  <div class="list-projects" select-none>
    <section v-for="[name, items] in groups" :key="name" class="grp">
      <header class="grp-head">
        <span class="grp-label">{{ name }}</span>
        <span class="grp-count">{{ items.length }}</span>
      </header>

      <div class="card-grid">
        <a
          v-for="project in items" :key="project.name" :href="project.link"
          target="_blank" rel="noopener" class="card"
        >
          <span class="card-icon">
            <img
              v-if="project.icon.startsWith('project_icons/')"
              :src="isDark ? project.icon_dark || project.icon : project.icon" alt=""
              :class="[project.icon_css, project.icon_hover_css]"
            >
            <span
              v-else :class="[project.icon, project.icon_css, project.icon_hover_css]" class="glyph"
              :style="project.glyph_size ? { fontSize: project.glyph_size } : undefined"
            />
          </span>
          <span class="card-text">
            <span class="card-name">{{ project.name }}</span>
            <span class="card-desc">{{ project.description }}</span>
          </span>
        </a>
      </div>
    </section>
  </div>
</template>

<style scoped>
.list-projects {
  max-width: 58rem;
  margin: 0 auto;
}

.grp:not(:first-child) {
  margin-top: 3rem;
}

/* 一条线管住整个分组：它压在这组列表顶上，卡片之间只留白，不铺线 */
.grp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  padding: 0 0 0.5rem;
  border-bottom: 1px solid var(--c-hairline);
}

.grp-label {
  font-size: var(--text-label);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--c-text-muted);
}

.grp-count {
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
  color: var(--c-text-faint);
}

/* 卡片之间只用留白分隔：分组已经由标题那条线框住，再叠发丝线会把整页读成一张长表 */
.card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.2rem 2.5rem;
  margin-top: 0.55rem;
}

.card {
  display: flex;
  align-items: flex-start;
  gap: 0.875rem;
  padding: 0.7rem 0;
  text-decoration: none;
  color: var(--c-text);
}

/* 图标整体压暗一档，悬停回满——彩色图标（emoji 类）也能一起变深 */
.card-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 1.875rem;
  height: 1.875rem;
  filter: saturate(0.5);
  opacity: 0.8;
  transition:
    filter 0.22s ease,
    opacity 0.22s ease;
}

.card:hover .card-icon {
  filter: saturate(1);
  opacity: 1;
}

.card-icon img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

/* 彩色类一直挂着，颜色本身就是"这一档"，悬停只让饱和度回满 */
.glyph {
  font-size: 1.875rem;
  line-height: 1;
}

.card-text {
  display: flex;
  flex-direction: column;
  gap: 0.1875rem;
  min-width: 0;
}

/* 名称、简介默认都比正文淡一档，悬停一起变深 */
.card-name {
  display: block;
  font-size: var(--text-body);
  line-height: 1.35;
  color: var(--c-text-muted);
  transition: color 0.22s ease;
}

.card:hover .card-name {
  color: var(--c-text-strong);
}

.card-desc {
  display: -webkit-box;
  font-size: var(--text-copy);
  line-height: 1.45;
  color: var(--c-text-faint);
  transition: color 0.22s ease;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.card:hover .card-desc {
  color: var(--c-text-muted);
}

@media (max-width: 720px) {
  .card-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
