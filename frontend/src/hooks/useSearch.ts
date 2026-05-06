import { useState, useEffect, useCallback } from 'react'
import { fetchSearch, SearchResponse, SearchParams } from '../lib/api'

export function useSearch(params: SearchParams) {
  const [data, setData] = useState<SearchResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(async (p: SearchParams) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchSearch(p)
      setData(res)
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    run(params)
  }, [params.q, params.level, params.service, params.tag, params.page])

  return { data, loading, error, refetch: () => run(params) }
}
