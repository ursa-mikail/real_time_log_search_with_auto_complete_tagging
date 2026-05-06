const BASE = '/api'

export interface Log {
  id: number
  service_name: string
  log_level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL'
  message: string
  tags: string[]
  metadata?: Record<string, unknown>
  created_at: string
}

export interface AutocompleteResult {
  tags: string[]
  services: string[]
}

export interface SearchResponse {
  logs: Log[]
  total: number
  page: number
  per_page: number
}

export interface StatsResponse {
  level_counts: Record<string, number>
  top_services: { service_name: string; count: number }[]
  total_logs: number
  recent_window_minutes: number
}

export interface SearchParams {
  q?: string
  level?: string
  service?: string
  tag?: string
  page?: number
  per_page?: number
}

export async function fetchAutocomplete(q: string): Promise<AutocompleteResult> {
  const res = await fetch(`${BASE}/autocomplete?q=${encodeURIComponent(q)}`)
  if (!res.ok) throw new Error('autocomplete failed')
  return res.json()
}

export async function fetchSearch(params: SearchParams): Promise<SearchResponse> {
  const sp = new URLSearchParams()
  if (params.q) sp.set('q', params.q)
  if (params.level) sp.set('level', params.level)
  if (params.service) sp.set('service', params.service)
  if (params.tag) sp.set('tag', params.tag)
  if (params.page) sp.set('page', String(params.page))
  if (params.per_page) sp.set('per_page', String(params.per_page))
  const res = await fetch(`${BASE}/search?${sp.toString()}`)
  if (!res.ok) throw new Error('search failed')
  return res.json()
}

export async function fetchStats(): Promise<StatsResponse> {
  const res = await fetch(`${BASE}/stats`)
  if (!res.ok) throw new Error('stats failed')
  return res.json()
}
