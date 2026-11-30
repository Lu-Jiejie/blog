declare module 'virtual:thinking' {
  const entries: import('~/types').ThinkingEntry[]
  export default entries
}

declare module 'virtual:thinking-meta' {
  const meta: Record<string, import('~/types').ThinkingRef>
  export default meta
}

declare module 'virtual:collection' {
  const data: {
    version: number
    groups: Partial<import('~/types').Collection>
  }
  export default data
}

declare module 'virtual:steam' {
  const data: {
    syncedAt?: string
    user?: import('~/types').SteamUser
    games: import('~/types').SteamGame[]
  }
  export default data
}

declare module 'virtual:bangumi' {
  const data: import('~/types').BangumiAnime[]
  export default data
}

declare module 'virtual:github' {
  const data: {
    syncedAt?: string
    contributions: import('~/types').GithubContributions
    languages: import('~/types').GithubLanguages
  }
  export default data
}

declare module 'virtual:netease' {
  const data: import('~/types').NeteaseSong[]
  export default data
}
