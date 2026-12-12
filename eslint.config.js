import antfu from '@antfu/eslint-config'

export default antfu(
  {
    formatters: true,
    markdown: false,
    unocss: false,
    ignores: [
      // Playnite 扩展：PowerShell 模块与 extension.yaml，不属于前端代码
      'scripts/playnite/**',
      // Playnite 导出的本机库：游戏名里可能带全角空格，是数据不是代码
      'data/local/**',
    ],
  },
).removeRules(
  'vue/valid-attribute-name',
  'vue/attributes-order',
)
