import type { GithubContributionDay, GithubContributions, GithubLanguages } from '~/types'
import { fetchJson, fetchText, log, requireEnv, writeJson } from './shared'

const REPO_URL = 'https://api.github.com'
const COLORS_URL = 'https://raw.githubusercontent.com/ozh/github-colors/master/colors.json'
const CONCURRENCY = 4

function githubHeaders(token: string): HeadersInit {
  return {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

function toWeeks(days: GithubContributionDay[]): GithubContributionDay[][] {
  const weeks: GithubContributionDay[][] = []
  for (const day of days) {
    if (weeks.length === 0 || weeks[weeks.length - 1].length === 7) {
      weeks.push([])
    }
    weeks[weeks.length - 1].push(day)
  }
  return weeks
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function cstToday(): string {
  return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date)
  next.setUTCDate(next.getUTCDate() + amount)
  return next
}

async function fetchContributions(username: string): Promise<GithubContributions> {
  const data = await fetchJson<{ contributions: GithubContributionDay[] }>(
    `https://github-contributions-api.jogruber.de/v4/${username}?y=last`,
  )

  const byDate = new Map(data.contributions.map(day => [day.date, day]))

  // 按东八区算今天：CI 跑在 UTC，直接用 UTC 日期会少掉今天这一格
  const today = new Date(`${cstToday()}T00:00:00Z`)
  let cursor = addDays(today, -370)
  // 日历按列排，第一列必须是周日；接口偶尔缺某一天，缺的补零，否则整列会错位
  cursor = addDays(cursor, -cursor.getUTCDay())

  const days: GithubContributionDay[] = []
  while (cursor <= today) {
    const date = isoDay(cursor)
    days.push(byDate.get(date) ?? { date, count: 0, level: 0 })
    cursor = addDays(cursor, 1)
  }

  return {
    total: days.reduce((sum, day) => sum + day.count, 0),
    weeks: toWeeks(days),
  }
}

async function fetchRepos(username: string, token: string) {
  const repos = await fetchJson<{ name: string, full_name: string, fork: boolean }[]>(
    `${REPO_URL}/users/${username}/repos?type=owner&per_page=100&sort=updated`,
    { headers: githubHeaders(token) },
  )
  return repos.filter(repo => !repo.fork)
}

async function fetchColors(): Promise<Record<string, string>> {
  try {
    const raw = JSON.parse(await fetchText(COLORS_URL)) as Record<string, { color: string | null }>
    return Object.fromEntries(
      Object.entries(raw).map(([language, info]) => [language, info.color || '#000000']),
    )
  }
  catch {
    // 拿不到配色表不影响占比，颜色退黑即可
    return {}
  }
}

async function fetchLanguages(username: string, token: string): Promise<GithubLanguages> {
  const [repos, colors] = await Promise.all([fetchRepos(username, token), fetchColors()])
  const bytes: Record<string, number> = {}

  for (let i = 0; i < repos.length; i += CONCURRENCY) {
    const batch = repos.slice(i, i + CONCURRENCY)
    const results = await Promise.all(batch.map(async (repo) => {
      try {
        return await fetchJson<Record<string, number>>(
          `${REPO_URL}/repos/${repo.full_name}/languages`,
          { headers: githubHeaders(token) },
        )
      }
      catch {
        return {}
      }
    }))

    for (const result of results) {
      for (const [language, size] of Object.entries(result)) {
        bytes[language] = (bytes[language] ?? 0) + Number(size)
      }
    }
  }

  const total = Object.values(bytes).reduce((sum, size) => sum + size, 0)
  return Object.fromEntries(
    Object.entries(bytes).map(([language, size]) => [language, {
      bytes: size,
      color: colors[language] ?? '#000000',
      percentage: total > 0 ? (size / total) * 100 : 0,
    }]),
  )
}

export async function syncGithub(): Promise<void> {
  const token = requireEnv('GITHUB_TOKEN')
  const username = requireEnv('GITHUB_USERNAME')

  const [contributions, languages] = await Promise.all([
    fetchContributions(username),
    fetchLanguages(username, token),
  ])

  const changed = await writeJson('data/snapshots/github.json', {
    syncedAt: new Date().toISOString(),
    contributions,
    languages,
  })
  log('github', `${contributions.total} 次贡献 / ${Object.keys(languages).length} 种语言${changed ? '，已更新' : '，无变化'}`)
}
