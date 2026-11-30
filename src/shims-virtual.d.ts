declare module 'virtual:thinking' {
  const entries: import('~/types').ThinkingEntry[]
  export default entries
}

declare module 'virtual:thinking-meta' {
  const meta: Record<string, import('~/types').ThinkingRef>
  export default meta
}
