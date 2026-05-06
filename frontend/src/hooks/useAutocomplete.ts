import { useState, useEffect, useRef, useCallback } from 'react'
import { fetchAutocomplete, AutocompleteResult } from '../lib/api'

interface CacheEntry {
  data: AutocompleteResult
  expiresAt: number
}

const cache = new Map<string, CacheEntry>()
const CACHE_TTL = 10_000 // 10 seconds

export function useAutocomplete(query: string, enabled: boolean) {
  const [result, setResult] = useState<AutocompleteResult>({ tags: [], services: [] })
  const [loading, setLoading] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async (q: string) => {
    const cached = cache.get(q)
    if (cached && Date.now() < cached.expiresAt) {
      setResult(cached.data)
      return
    }
    setLoading(true)
    try {
      const data = await fetchAutocomplete(q)
      cache.set(q, { data, expiresAt: Date.now() + CACHE_TTL })
      setResult(data)
    } catch {
      // silently fail autocomplete
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => load(query), 160)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [query, enabled, load])

  return { result, loading }
}
