import type { Plugin } from 'vite'
import path from 'node:path'
import process from 'node:process'
import MDMagicLink from '@lu-jiejie/markdown-it-magic-link'
import MDShiki from '@shikijs/markdown-it'
import { transformerNotationDiff, transformerNotationHighlight, transformerNotationWordHighlight } from '@shikijs/transformers'
import { rendererRich, transformerTwoslash } from '@shikijs/twoslash'
import Vue from '@vitejs/plugin-vue'
import fs from 'fs-extra'
import matter from 'gray-matter'
import MDAnchor from 'markdown-it-anchor'
import MDCopyCode from 'markdown-it-copy-code'
import MDGithubAlerts from 'markdown-it-github-alerts'
import MDLinkAttributes from 'markdown-it-link-attributes'
import UnoCSS from 'unocss/vite'
import TurboConsole from 'unplugin-turbo-console/vite'
import Components from 'unplugin-vue-components/vite'
import Markdown from 'unplugin-vue-markdown/vite'
import { defineConfig } from 'vite'
import VueRouter from 'vue-router/vite'
import extractToc from './scripts/build/extract-toc'
import { slugify } from './scripts/build/slugify'
import { loadThinkingEntries, loadThinkingMeta } from './scripts/data/thinking-data'
import { createLogger } from './scripts/shared/log'

// 随想数据就在这个仓库里：data/thinking/<日期>.md 是人写的源文件，
// 抓下来的元数据缓存在 data/thinking/meta/，构建时合成一份走虚拟模块
// 直接编译进页面——线上不再有客户端拉取，抓取器也看得见。
const THINKING_VIRTUAL_ID = 'virtual:thinking'
const THINKING_RESOLVED_ID = '\0virtual:thinking'
const THINKING_META_VIRTUAL_ID = 'virtual:thinking-meta'
const THINKING_META_RESOLVED_ID = '\0virtual:thinking-meta'

// dev 默认混入演示条目；带 BUILD_PREVIEW=1 起 dev 就只读真实数据，页面与线上构建完全一致
const PREVIEW_ENV = 'BUILD_PREVIEW'

const thinkingLog = createLogger('vite:thinking')
const dataLog = createLogger('vite:data')

// vite-ssg 会分别构建客户端与服务端两份，同一进程里只该播报一次
let thinkingAnnounced = false
let dataAnnounced = false
// 服务端那份 bundle 不参与首屏，别让同一行播报两遍
let silentBuild = false

// 机器抓好的快照，原样编译进构建产物，运行时不发请求；人写的数据直接在代码里 import
const JSON_DATA_MODULES: Record<string, string> = {
  'virtual:steam': 'data/snapshots/steam.json',
  'virtual:bangumi': 'data/snapshots/bangumi.json',
  'virtual:netease': 'data/snapshots/netease.json',
  'virtual:github': 'data/snapshots/github.json',
}

function jsonData(): Plugin {
  const resolved = (id: string) => id.startsWith('\0') ? JSON_DATA_MODULES[id.slice(1)] : undefined
  const announce = () => {
    if (dataAnnounced || silentBuild)
      return
    dataAnnounced = true
    const names = Object.keys(JSON_DATA_MODULES).map(id => id.replace('virtual:', ''))
    dataLog.info(`${names.join(' / ')} · ${names.length} 份快照`)
  }

  return {
    name: 'json-data',
    configResolved(config) {
      silentBuild = config.command === 'build' && !!config.build.ssr
    },
    buildStart() {
      announce()
    },
    resolveId(id) {
      if (JSON_DATA_MODULES[id])
        return `\0${id}`
      return undefined
    },
    load(id) {
      const file = resolved(id)
      if (!file)
        return undefined
      return `export default ${fs.readFileSync(path.resolve(__dirname, file), 'utf-8')}`
    },
    configureServer(server) {
      announce()
      const files = Object.values(JSON_DATA_MODULES).map(file => path.resolve(__dirname, file))
      for (const file of files)
        server.watcher.add(file)
      const reload = (changed: string) => {
        if (!files.includes(path.resolve(changed)))
          return
        for (const id of Object.keys(JSON_DATA_MODULES)) {
          const mod = server.moduleGraph.getModuleById(`\0${id}`)
          if (mod)
            server.moduleGraph.invalidateModule(mod)
        }
      }
      server.watcher.on('add', reload)
      server.watcher.on('change', reload)
    },
  }
}

function thinkingData(): Plugin {
  let includeSample = false

  // 启动时报一次家底：条数、卡片数、缓存条数，以及有没有混进演示数据
  async function announce() {
    if (thinkingAnnounced || silentBuild)
      return
    thinkingAnnounced = true

    const real = await loadThinkingEntries(__dirname, false)
    const all = includeSample ? await loadThinkingEntries(__dirname, true) : real
    const meta = await loadThinkingMeta(__dirname, includeSample)
    const cards = all.entries.reduce((sum, entry) => sum + (entry.refs?.length ?? 0), 0)

    const parts = [`${all.entries.length} 条碎碎念`, `${cards} 张引用卡`, `缓存 ${Object.keys(meta).length} 条`]
    const demo = all.entries.length - real.entries.length
    if (demo)
      parts.push(`${demo} 条演示数据（${PREVIEW_ENV}=1 可关）`)
    thinkingLog.info(parts.join(' · '))

    for (const warning of new Set([...real.warnings, ...all.warnings]))
      thinkingLog.warn(warning)
  }

  return {
    name: 'thinking-data',
    configResolved(config) {
      // sample 只进 dev 的预览数据：构建产物里永远只有真实碎碎念
      includeSample = config.command === 'serve' && process.env[PREVIEW_ENV] !== '1'
    },
    buildStart() {
      return announce()
    },
    resolveId(id) {
      if (id === THINKING_VIRTUAL_ID)
        return THINKING_RESOLVED_ID
      if (id === THINKING_META_VIRTUAL_ID)
        return THINKING_META_RESOLVED_ID
      return undefined
    },
    async load(id) {
      // 只报警告不中断构建：格式写歪了不该让整站发不出去
      if (id === THINKING_RESOLVED_ID) {
        const { entries } = await loadThinkingEntries(__dirname, includeSample)
        return `export default ${JSON.stringify(entries)}`
      }

      // 正文里的引用卡按 url 查这张表，碎碎念和文章共用同一份缓存
      if (id === THINKING_META_RESOLVED_ID) {
        const meta = await loadThinkingMeta(__dirname, includeSample)
        return `export default ${JSON.stringify(meta)}`
      }

      return undefined
    },
    configureServer(server) {
      void announce()
      // 源文件或 meta 缓存任一变动都重建模块，dev 里改 md 立刻能看到结果
      const dir = path.resolve(__dirname, 'data/thinking')
      server.watcher.add(dir)
      const reload = (file: string) => {
        if (!file.startsWith(dir))
          return
        for (const id of [THINKING_RESOLVED_ID, THINKING_META_RESOLVED_ID]) {
          const mod = server.moduleGraph.getModuleById(id)
          if (mod)
            server.moduleGraph.invalidateModule(mod)
        }
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', reload)
      server.watcher.on('change', reload)
      server.watcher.on('unlink', reload)
    },
  }
}

// 「鹿解巢」在 Noto Serif SC 里落在这三个 unicode-range 子集，每个字重共用同一份文件
const HERO_FONT_FACES = [
  'notoserifsc-3bee31fa.woff2',
  'notoserifsc-52a369bc.woff2',
  'notoserifsc-fc88659f.woff2',
]

export default defineConfig({
  resolve: {
    alias: {
      '~/': `${path.resolve(__dirname, 'src')}/`,
      '@data/': `${path.resolve(__dirname, 'data')}/`,
    },
  },
  server: {
    // 开发时先把这些文件转换一遍：UnoCSS 的类是随模块转换逐个收集、再生成 CSS 的，
    // 不预热的话首屏会先按「还没有这些类」画一帧，CSS 补上后再跳一下。
    // 构建产物里 CSS 在 head 里一次性链入，所以这个问题只在 dev 出现。
    warmup: {
      clientFiles: [
        './src/main.ts',
        './src/App.vue',
        './src/components/**/*.vue',
        './pages/**/*.vue',
      ],
    },
  },
  optimizeDeps: {
    // 依赖扫描器不解析 .vue，只从 SFC 里 import 的包要在这里显式声明，
    // 否则首次访问时才会被发现，触发「重新预构建 + 整页 reload」
    include: [
      'vue',
      'vue-router',
      '@vueuse/core',
      '@unhead/vue',
      '@tonejs/midi',
      'tone',
      'overlayscrollbars',
      'overlayscrollbars-vue',
      '@unpic/placeholder',
      'markdown-it-copy-code',
      'dayjs',
      'dayjs/plugin/localizedFormat.js',
      'nprogress',
      'pixi.js',
      'simplex-noise',
      'vite-ssg',
      'vue-router-better-scroller',
    ],
  },
  plugins: [
    thinkingData(),

    jsonData(),

    UnoCSS(),

    VueRouter({
      extensions: ['.vue', '.md'],
      routesFolder: 'pages',
      extendRoute(route) {
        const path = route.components.get('default')

        if (path && path.endsWith('.md')) {
          const content = fs.readFileSync(path, 'utf-8')
          const { data } = matter(content)
          // Get the table of contents and add it to route meta
          const { toc } = extractToc(path)

          route.addToMeta({
            frontmatter: data,
            toc,
          })
        }
      },
    }),

    Vue({
      include: [/\.vue$/, /\.md$/],
      features: {
        propsDestructure: true,
      },
    }),

    Markdown({
      wrapperComponent: (id) => {
        if (id.endsWith('/pages/index.md'))
          return 'IndexLayout'
        // posts 下的非 index.md 才是文章，列表页和独立页都走 PageLayout
        if (id.includes('/pages/posts/') && !id.endsWith('/index.md'))
          return 'PostLayout'
        return 'PageLayout'
      },
      headEnabled: true,
      exportFrontmatter: false,
      exposeFrontmatter: false,
      exposeExcerpt: false,
      markdownItOptions: {
        quotes: '""\'\'',
      },
      async markdownItSetup(md) {
        // shiki markdown it
        md.use(await MDShiki({
          themes: {
            light: 'vitesse-light',
            dark: 'vitesse-dark',
          },
          defaultColor: false,
          cssVariablePrefix: '--s-',
          transformers: [
            transformerTwoslash({
              explicitTrigger: true,
              renderer: rendererRich(),
            }),
            transformerNotationDiff(),
            transformerNotationHighlight(),
            transformerNotationWordHighlight(),
          ],
        }) as any)

        // 标题锚点
        md.use(MDAnchor as any, {
          slugify,
          permalink: MDAnchor.permalink.linkInsideHeader({
            symbol: '#',
            renderAttrs: () => ({
              'aria-hidden': 'true',
            }),
          }),
        })

        // 链接属性
        md.use(MDLinkAttributes as any, {
          matcher: (link: string) => link.startsWith('http'),
          attrs: {
            target: '_blank',
            rel: 'noopener noreferrer',
          },
        })

        // 魔法链接
        md.use(MDMagicLink as any, {
          // platformUsers: {
          //   bili: {
          //     'lu-jiejie': {
          //       link: '',
          //       avatarUrl: '//wsrv.nl/?url=https://i0.hdslb.com/bfs/face/9eeb889c3a709a94f3893ceda8e1f0d3c222f698.jpg',
          //       displayName: 'Lu Jiejie',
          //     },
          //   },
          // },
        })

        // GitHub 提示块
        md.use(MDGithubAlerts as any)

        // 代码复制
        md.use(MDCopyCode as any, {})

        // 正文里写 ```ref <链接> 就是一张引用卡；数据构建期注入，运行时零请求
        const fence = md.renderer.rules.fence!
        md.renderer.rules.fence = (tokens, idx, options, env, self) => {
          const token = tokens[idx]
          if (token.info.trim() === 'ref') {
            const url = token.content.trim().split(/\s+/)[0]
            return /^https?:\/\//.test(url) ? `<RefCard url="${url}" />\n` : ''
          }
          return fence(tokens, idx, options, env, self)
        }
      },
    }),

    Components({
      dirs: ['src/components', 'src/wrappers'],
      extensions: ['vue', 'md'],
      dts: true,
      include: [/\.vue$/, /\.vue\?vue/, /\.md$/],
    }),
    TurboConsole({
    }),
  ],

  ssgOptions: {
    formatting: 'minify',
    // 首屏标题用的衬线字子集先发出去：字体分片太多，等 CSS 到齐再下就会先闪一次回退字体
    onPageRendered(route, html) {
      if (route !== '/')
        return html
      const links = HERO_FONT_FACES
        .map(file => `<link rel="preload" as="font" type="font/woff2" crossorigin="anonymous" href="/assets/fonts/${file}">`)
        .join('')
      return html.replace('</head>', `${links}</head>`)
    },
  },
})
