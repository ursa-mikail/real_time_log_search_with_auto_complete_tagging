import { useState, useEffect } from 'react'
import { fetchStats, StatsResponse } from '../lib/api'

export function useStats() {
  const [stats, setStats] = useState<StatsResponse | null>(null)

  useEffect(() => {
    const load = async () => {
      try { setStats(await fetchStats()) } catch {}
    }
    load()
    const t = setInterval(load, 15_000)
    return () => clearInterval(t)
  }, [])

  return stats
}
