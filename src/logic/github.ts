import type { GithubContributions, GithubLanguages } from '~/types'
import github from 'virtual:github'

/** 过去一年的贡献日历与语言分布：机器抓好的快照，data/github.json */
export function getContributions(): GithubContributions {
  return github.contributions
}

export function getLanguages(): GithubLanguages {
  return github.languages
}

export function getGithubSyncedAt(): string | undefined {
  return github.syncedAt
}
