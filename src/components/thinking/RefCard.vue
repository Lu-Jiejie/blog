<script setup lang="ts">
import type { ThinkingRef } from '~/types'
import META from 'virtual:thinking-meta'
import { computed, ref } from 'vue'
import { thinkingAssetUrl } from '~/data/readers/thinking'
import { imgProxy } from '~/logic'

const props = defineProps<{ item?: ThinkingRef, url?: string }>()

// 两种用法：随想和文章里传 url（数据来自构建期注入的表），别处直接传现成的 item
const item = computed<ThinkingRef>(() => props.item
  ?? (props.url ? META[props.url] : undefined)
  ?? { type: 'link', url: props.url ?? '' })

const isRepo = computed(() => item.value.type === 'repo')
// 普通网页链接用大标题版；reading（在读的书）也走这版，它同样没有海报
const isPlainLink = computed(() => item.value.type === 'link' || item.value.type === 'reading')

const host = computed(() => {
  try {
    return new URL(item.value.url).hostname.replace(/^www\./, '')
  }
  catch {
    return ''
  }
})

const pathParts = computed(() => {
  try {
    return new URL(item.value.url).pathname.split('/').filter(Boolean)
  }
  catch {
    return [] as string[]
  }
})

// 维基百科有自己的版式，认站点而不是认 type：同一个条目可能被写成 link 也可能被写成 reading
const isWiki = computed(() => /(?:^|\.)wikipedia\.org$/i.test(host.value))

// 图标在构建期就收进仓库（scripts/data/thinking-sync.ts），生产环境同源直取，不用等外部图标库
const faviconSrc = computed(() => {
  const file = item.value.favicon
  return file ? thinkingAssetUrl(file) : ''
})

const faviconBroken = ref(false)
const showFavicon = computed(() => !!faviconSrc.value && !faviconBroken.value)

function onFaviconError() {
  faviconBroken.value = true
}

const owner = computed(() => (pathParts.value[0] ?? '').toUpperCase())
const repoName = computed(() => pathParts.value[1] ?? '')

const title = computed(() => {
  // 仓库卡的大标题只放仓库名，owner 放在上面的 REPOSITORY 行里
  if (isRepo.value)
    return repoName.value || item.value.title || item.value.url
  const raw = item.value.title || item.value.url
  // 维基百科抓不到 API 时会退回 og:title，尾巴上挂着「- 维基百科，自由的百科全书」
  return isWiki.value ? raw.replace(/\s*[-–—]\s*维基百科.*$/, '') : raw
})

/** 卡片顶部的分类行：仓库显示「仓库 · OWNER」，音乐补上「收听」，其余直接用副标题 */
const kindLine = computed(() => {
  if (isRepo.value)
    return `仓库${owner.value ? ` · ${owner.value}` : ''}`
  if (item.value.type === 'music')
    return item.value.subtitle ? `收听 · ${item.value.subtitle}` : '收听'
  return item.value.subtitle || ''
})

/** GitHub 语言色，取不到就灰点 */
const LANGUAGE_COLORS: Record<string, string> = {
  'TypeScript': '#3178c6',
  'JavaScript': '#f1e05a',
  'Vue': '#41b883',
  'Swift': '#f05138',
  'Python': '#3572a5',
  'Rust': '#dea584',
  'Go': '#00add8',
  'Java': '#b07219',
  'C++': '#f34b7d',
  'C': '#555555',
  'Shell': '#89e051',
  'HTML': '#e34c26',
  'CSS': '#563d7c',
  'Ruby': '#701516',
  'Kotlin': '#a97bff',
  'Dart': '#00b4ab',
}

const languageColor = computed(() => LANGUAGE_COLORS[item.value.subtitle ?? ''] ?? 'var(--c-border)')

// 视频站点的封面是 16:9 的，硬裁成方形会把画面切掉，所以单独给一档横版尺寸
const isVideoHost = computed(() => /(?:^|\.)(?:bilibili\.com|youtube\.com|youtu\.be|vimeo\.com|douyin\.com)$/i.test(host.value))

// 仓库里的封面已经按卡片尺寸存过了，只有外链（下载失败时留下的）才需要再过一遍代理缩图
const localCover = computed(() => (item.value.cover ? thinkingAssetUrl(item.value.cover) : ''))
const needsProxy = computed(() => /^https?:\/\//.test(item.value.cover ?? ''))

function thumbOf(width: number, height: number) {
  if (!localCover.value)
    return ''
  return needsProxy.value ? imgProxy(localCover.value, `w=${width}&h=${height}&fit=cover`) : localCover.value
}

const posterThumb = computed(() => thumbOf(192, 288))
const squareThumb = computed(() => thumbOf(180, 180))
const wideThumb = computed(() => thumbOf(320, 180))

// 只有影视/动画/游戏的海报是竖的；视频的封面是横的；专辑封面、仓库头像都是方的
const coverMode = computed<'poster' | 'wide' | 'square'>(() => {
  if (isVideoHost.value)
    return 'wide'
  if (item.value.type === 'watched' || item.value.type === 'reading' || item.value.type === 'played')
    return 'poster'
  return 'square'
})

const coverSrc = computed(() => {
  if (coverMode.value === 'poster')
    return posterThumb.value
  if (coverMode.value === 'wide')
    return wideThumb.value
  return squareThumb.value
})

const coverClass = computed(() => `thumb--${coverMode.value}`)

// 抓来的封面经常 404 或防盗链，坏掉就整块藏起来，别留一个破图标
function hideBrokenCover(event: Event) {
  const img = event.target as HTMLImageElement
  img.style.display = 'none'
}
</script>

<template>
  <!-- 仓库：REPOSITORY 行 + 右侧星数，大标题，底部语言色点，右侧方形 logo -->
  <a
    v-if="isRepo"
    class="card card--repo no-prose"
    :href="item.url"
    target="_blank"
    rel="noopener noreferrer"
  >
    <span class="repo-body">
      <span class="repo-head">
        <span class="card-kind">
          {{ kindLine }}
        </span>
        <span v-if="item.stars" class="repo-stars">
          <span class="i-carbon-star card-kind-icon" aria-hidden="true" />
          {{ item.stars }}
        </span>
      </span>
      <span class="card-title">{{ title }}</span>
      <span class="card-meta">
        <span class="card-host-line">
          <img v-if="showFavicon" class="card-favicon" :src="faviconSrc" alt="" @error="onFaviconError">
          <span v-else class="i-carbon-earth card-meta-icon" aria-hidden="true" />
          <span class="card-host">{{ host }}</span>
        </span>
        <span v-if="item.subtitle" class="repo-lang">
          <span class="repo-dot" :style="{ backgroundColor: languageColor }" />
          {{ item.subtitle }}
        </span>
      </span>
    </span>

    <img v-if="item.cover" class="thumb thumb--square" :src="squareThumb" alt="" loading="lazy" @error="hideBrokenCover">
  </a>

  <!-- 维基百科：辞条版式，左侧一道细线当旁注，标题用衬线，摘要多给一行 -->
  <a
    v-else-if="isWiki"
    class="card card--wiki no-prose"
    :href="item.url"
    target="_blank"
    rel="noopener noreferrer"
  >
    <span class="card-body">
      <span class="wiki-text">
        <span v-if="kindLine" class="card-kind">{{ kindLine }}</span>
        <span class="card-title card-title--wiki">{{ title }}</span>
        <span v-if="item.description" class="card-description">{{ item.description }}</span>
      </span>
      <span class="card-meta">
        <span class="card-host-line">
          <img v-if="showFavicon" class="card-favicon" :src="faviconSrc" alt="" @error="onFaviconError">
          <span v-else class="i-carbon-earth card-meta-icon" aria-hidden="true" />
          <span class="card-host">{{ host }}</span>
        </span>
      </span>
    </span>
  </a>

  <!-- 普通链接：无封面的标题 + 摘要 + 地球图标元信息行 -->
  <a
    v-else-if="isPlainLink"
    class="card card--link no-prose"
    :href="item.url"
    target="_blank"
    rel="noopener noreferrer"
  >
    <span class="card-body">
      <span v-if="item.subtitle" class="card-kind">{{ item.subtitle }}</span>
      <span class="card-title card-title--lg">{{ title }}</span>
      <span v-if="item.description" class="card-description">{{ item.description }}</span>
      <span class="card-meta">
        <span class="card-host-line">
          <img v-if="showFavicon" class="card-favicon" :src="faviconSrc" alt="" @error="onFaviconError">
          <span v-else class="i-carbon-earth card-meta-icon" aria-hidden="true" />
          <span class="card-host">{{ host }}</span>
        </span>
        <span v-if="item.rating" class="card-rating">
          <span class="i-carbon-star-filled card-rating-icon" aria-hidden="true" />{{ item.rating }}
        </span>
      </span>
    </span>

    <img v-if="item.cover" class="thumb" :class="coverClass" :src="coverSrc" alt="" loading="lazy" @error="hideBrokenCover">
  </a>

  <!-- 影视 / 动画 / 音乐：左侧文字、右侧封面 -->
  <a
    v-else
    class="card card--media no-prose"
    :href="item.url"
    target="_blank"
    rel="noopener noreferrer"
  >
    <span class="card-body">
      <span v-if="kindLine" class="card-kind">{{ kindLine }}</span>
      <span class="card-title">{{ title }}</span>
      <span v-if="item.description" class="card-description">{{ item.description }}</span>
      <span class="card-meta">
        <span class="card-host-line">
          <img v-if="showFavicon" class="card-favicon" :src="faviconSrc" alt="" @error="onFaviconError">
          <span v-else class="i-carbon-earth card-meta-icon" aria-hidden="true" />
          <span class="card-host">{{ host }}</span>
        </span>
        <span v-if="item.rating" class="card-rating">
          <span class="i-carbon-star-filled card-rating-icon" aria-hidden="true" />{{ item.rating }}
        </span>
      </span>
    </span>

    <img v-if="item.cover" class="thumb" :class="coverClass" :src="coverSrc" alt="" loading="lazy" @error="hideBrokenCover">
  </a>
</template>

<style scoped>
.card {
  --uno: relative flex gap-4 rounded-lg p-4 important-op-100;
  --uno: bg-[var(--c-paper)] border border-[var(--c-hairline)];
  --uno: transition-colors duration-300;
}

/* hover 必须单独写：--uno 里的 `hover:` 不生成选择器 */
.card:hover {
  background-color: var(--c-paper-hover);
}

.card-body,
.repo-body {
  --uno: flex min-w-0 flex-1 flex-col gap-1.5;
}

/* 仓库卡的顶部一行：左边 REPOSITORY · OWNER，右边星数 */
.repo-head {
  --uno: flex items-center justify-between gap-3;
}

/* 分类行：豆瓣的「电影 · 2001」、仓库的「REPOSITORY · MX-SPACE」。这是真正的信息，不能淡到看不见 */
.card-kind {
  --uno: inline-flex items-baseline gap-1 tracking-[0.08em];

  font-size: var(--text-label);
  color: var(--c-text-muted);
}

/* 图标按字高（cap height）取尺寸、底边落在基线上，才和旁边的文字数字齐平 */
.card-kind-icon,
.card-rating-icon {
  --uno: h-[0.75em] w-[0.75em];
}

/* 标题最多两行：抓来的标题常常又长又带噪音 */
.card-title {
  --uno: leading-snug font-medium;

  font-size: var(--text-body);
  color: var(--c-text);
  --uno: overflow-hidden;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.card--link .card-title--lg {
  --uno: leading-6 font-semibold;

  font-size: var(--text-title);
  -webkit-line-clamp: 2;
}

/* 摘要最多两行，是抓来的快照，只用来判断要不要点进去 */
.card-description {
  --uno: leading-5;

  font-size: var(--text-copy);
  color: var(--c-text-muted);
  --uno: overflow-hidden;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

/* 底部元信息：站点 favicon + 域名。卡片里文字高时沉到底部，别让它浮在半空 */
.card-meta {
  --uno: flex items-center gap-2;

  font-size: var(--text-label);
  color: var(--c-text-muted);
  margin-top: auto;
}

/* 元信息行：域名在最左，评分 / 语言这类附加信息紧跟在域名右侧 */
.card-host-line {
  --uno: inline-flex min-w-0 items-center gap-1.5;
}

/* favicon 尺寸固定成 1em，跟文字基线对齐；不同站点的图标长宽比不一，object-contain 别拉变形 */
.card-favicon {
  --uno: h-3.5 w-3.5 flex-shrink-0 rounded-sm object-contain;
  --uno: bg-transparent;
}

/* 图标的视觉重心比文字的基线略高一丁点，域名往下压 1px 看着才齐 */
.card-host {
  --uno: relative top-[1px] truncate;
}

/* 兜底的地球图标要和 favicon 同框同高，否则字形基线把它顶上去。
   图标本身是 1em 见方，所以用 font-size 定尺寸，不必跟图标工具类抢 width/height */
.card-meta-icon {
  --uno: relative top-[1px] block flex-shrink-0;

  font-size: 0.875rem;
  color: var(--c-text-faint);
}

/* 豆瓣评分单独压深一档，别和域名混成一片灰 */
.card-rating {
  --uno: inline-flex flex-shrink-0 items-baseline gap-1 tabular-nums;

  font-size: var(--text-label);
  color: var(--c-text);
}

.thumb {
  --uno: flex-shrink-0 object-cover rounded bg-[var(--c-fill)];
}

.thumb--poster {
  --uno: h-27 w-18;
}

.thumb--square {
  --uno: h-16 w-16;
}

/* 视频封面是 16:9，按原比例显示，不裁画面；窄屏先收窄一点，别挤掉标题 */
.thumb--wide {
  --uno: h-20 w-34;
}

@media (min-width: 40rem) {
  .thumb--wide {
    --uno: h-24 w-42;
  }
}

/* 仓库的星数，现在在 .repo-head 里，跟着 logo 左边对齐 */
.repo-stars {
  --uno: inline-flex flex-shrink-0 items-baseline gap-1 tabular-nums;

  font-size: var(--text-label);
  color: var(--c-text-muted);
}

/* 语言是「色点 + 文字」，圆点按居中走；星号是字形，跟数字共享基线 */
.repo-lang {
  --uno: inline-flex flex-shrink-0 items-center gap-1.5;

  font-size: var(--text-label);
  color: var(--c-text-muted);
}

.repo-dot {
  --uno: h-2 w-2 flex-shrink-0 rounded-full;
}

/* 辞条卡：一道细线当旁注，标题换衬线，摘要多给一行把定义说完；出处行落在细线下方 */
.wiki-text {
  --uno: flex flex-col gap-1.5;

  border-left: 2px solid var(--c-fill);
  padding-left: 0.875rem;
}

.card-title--wiki {
  font-family: var(--font-serif);
  font-size: var(--text-title);
  font-weight: 400;
  line-height: 1.4;
}

.card--wiki .card-description {
  -webkit-line-clamp: 3;
}
</style>
