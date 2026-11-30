export interface Project {
  name: string
  link: string
  description: string
  icon: string
  icon_dark?: string
  icon_css?: string
  icon_hover_css?: string
  /** 字形图标的字号，覆盖默认的 1.875rem；个别图标自带的留白不一样，视觉上会显大 */
  glyph_size?: string
  category: string
}
export type Projects = Record<string, Project[]>

export const projectsData: Project[] = [
  {
    name: 'bili-live-listener',
    link: 'https://github.com/Lu-Jiejie/bili-live-listener',
    description: 'Listen to Bilibili live room events.',
    icon: 'i-ri-bilibili-line',
    icon_hover_css: 'color-hex-00a1d6 op-100',
    category: 'NPM Packages',
  },
  {
    name: 'flowmit',
    link: 'https://github.com/Lu-Jiejie/flowmit',
    description: 'Commit easily and strictly step by step.',
    icon: 'i-bx-git-commit',
    icon_hover_css: 'color-green op-100',
    category: 'NPM Packages',
  },
  {
    name: 'ncreate',
    link: 'https://github.com/Lu-Jiejie/ncreate',
    description: 'Create your new project from a NPM, GitHub or local template conveniently.',
    icon: 'i-ri-folder-add-line',
    icon_hover_css: 'color-amber op-100',
    category: 'NPM Packages',
  },
  {
    name: 'vaultify',
    link: 'https://github.com/Lu-Jiejie/vaultify',
    description: 'Manage the configuration file for your command-line projects conveniently.',
    icon: 'i-carbon-document-configuration',
    icon_hover_css: 'color-neutral op-100',
    category: 'NPM Packages',
  },
  {
    name: 'gitignore-to-minimatch',
    link: 'https://github.com/Lu-Jiejie/gitignore-to-minimatch',
    description: 'Convert .gitignore patterns to minimatch patterns.',
    icon: 'i-qlementine-icons-match-regexp-16',
    icon_hover_css: 'color-red op-100',
    category: 'NPM Packages',
  },
  {
    name: 'wooden-fish',
    link: 'https://github.com/Lu-Jiejie/wooden-fish',
    description: 'A command-line wooden fish app.',
    icon: 'i-ph-fish-simple',
    icon_hover_css: 'color-orange op-100',
    category: 'NPM Packages',
  },
  {
    name: 'cli-stepper',
    link: 'https://github.com/Lu-Jiejie/cli-stepper',
    description: 'A simple command-line tool for interactive step-by-step execution.',
    icon: 'i-material-symbols-light-steppers',
    icon_hover_css: 'color-teal op-100',
    category: 'NPM Packages',
  },
  {
    name: 'endless-progress',
    link: 'https://github.com/Lu-Jiejie/endless-progress',
    description: 'A simple endless progress number generator.',
    icon: 'i-material-symbols-progress-activity-sharp',
    icon_hover_css: 'color-indigo op-100',
    category: 'NPM Packages',
  },
  {
    name: 'prompts-plus',
    link: 'https://github.com/Lu-Jiejie/prompts-plus',
    description: 'Lightweight, beautiful and user-friendly prompts.',
    icon: 'i-tabler-prompt',
    icon_hover_css: 'color-pink op-100',
    category: 'NPM Packages',
  },
  {
    name: 'Recent Projects',
    link: 'https://github.com/Lu-Jiejie/raycast-recent-projects',
    description: 'Access your recent projects easily.',
    icon: 'project_icons/recent-project.png',
    icon_dark: 'project_icons/recent-project@dark.png',
    icon_hover_css: 'grayscale-0 contrast-100 op-100 dark:contrast-100',
    category: 'Raycast Extensions',
  },
  {
    name: 'Multi Translate',
    link: 'https://github.com/Lu-Jiejie/raycast-multi-translate',
    description: 'Translate text using multiple translate services',
    icon: 'project_icons/multi-translate.png',
    icon_hover_css: 'grayscale-0 op-100',
    category: 'Raycast Extensions',
  },
  {
    name: 'Trending',
    link: 'https://github.com/Lu-Jiejie/raycast-trending',
    description: 'A Raycast extension for exploring trending content and more.',
    icon: 'project_icons/trending.png',
    icon_hover_css: 'grayscale-0 contrast-100 op-100',
    category: 'Raycast Extensions',
  },
  {
    name: 'Open in XX',
    link: 'https://github.com/Lu-Jiejie/vscode-open-in-xx',
    description: 'Open links associated with current repo quickly.',
    icon: 'i-material-symbols-open-in-browser',
    icon_hover_css: 'color-blue op-100',
    category: 'VSCode Extensions',
  },
  {
    name: 'Smart Select',
    link: 'https://github.com/Lu-Jiejie/vscode-smart-select',
    description: 'Select the right code scope with double click.',
    icon: 'i-ph-brackets-curly-duotone',
    icon_hover_css: 'color-cyan op-100',
    category: 'VSCode Extensions',
  },
  {
    name: 'Bilibili Random Play',
    link: 'https://github.com/Lu-Jiejie/UserScript/tree/main/packages/bilibili-random-play',
    description: 'Allow random play of Bilibili videos.',
    icon: 'i-ri-bilibili-line',
    icon_hover_css: 'color-hex-00a1d6 op-100',
    category: 'User Scripts',
  },
  {
    name: 'Copyable',
    link: 'https://github.com/Lu-Jiejie/UserScript/tree/main/packages/copyable',
    description: 'Make text selectable and copyable on any website.',
    icon: 'i-ri-file-copy-line',
    icon_hover_css: 'color-green op-100',
    category: 'User Scripts',
  },
  {
    name: 'South Multiply',
    link: 'https://github.com/Lu-Jiejie/UserScript/tree/main/packages/south-multiply',
    description: 'Enhance experience of South-Plus website.',
    icon: 'i-simple-icons-tampermonkey',
    glyph_size: '1.5rem',
    icon_hover_css: 'color-green-600 op-100',
    category: 'User Scripts',
  },
  {
    name: 'Fuck or Not',
    link: 'https://github.com/Lu-Jiejie/fuck-or-not',
    description: 'A website to analyze image attractiveness using AI.',
    icon: 'i-fxemoji-nooneunder18symbol',
    icon_hover_css: 'saturate-100 dark:brightness-100 op-100',
    category: 'Other Projects',
  },
  {
    name: 'Multi Translate for FlowLauncher',
    link: 'https://github.com/Lu-Jiejie/flow-launcher-multi-translate',
    description: 'Translate text using multiple translate services in Flow Launcher.',
    icon: 'project_icons/multi-translate.png',
    icon_hover_css: 'grayscale-0 op-100',
    category: 'Other Projects',
  },
  {
    name: 'Octopath Traveler 2 Fast Travel to Anywhere',
    link: 'https://github.com/Lu-Jiejie/Octopath_Traveler_2_Fast_Travel_Anywhere',
    description: 'A mod to enable fast travel to any location in Octopath Traveler 2.',
    icon: 'i-lucide-gamepad-2',
    icon_hover_css: 'color-purple op-100',
    category: 'Other Projects',
  },
  {
    name: 'Powershell Prompt Starship',
    link: 'https://github.com/Lu-Jiejie/Powershell-prompt-starship',
    description: 'Change your Windows Powershell prompt to Starship style using only several ps1 scripts',
    icon: 'i-simple-icons-starship',
    icon_hover_css: 'color-rose op-100',
    category: 'Other Projects',
  },
]
