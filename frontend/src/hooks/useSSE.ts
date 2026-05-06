import { useState, useEffect, useRef } from 'react'
import { Log } from '../lib/api'

export function useSSE(maxItems = 30) {
  const [liveLogs, setLiveLogs] = useState<Log[]>([])
  const [connected, setConnected] = useState(false)
  const esRef = useRef<EventSource | null>(null)

  useEffect(() => {
    const es = new EventSource('/api/sse')
    esRef.current = es

    es.onopen = () => setConnected(true)
    es.onerror = () => setConnected(false)

    es.onmessage = (e) => {
      try {
        const log: Log = JSON.parse(e.data)
        setLiveLogs(prev => [log, ...prev].slice(0, maxItems))
      } catch {
        // ignore malformed
      }
    }

    return () => {
      es.close()
      setConnected(false)
    }
  }, [maxItems])

  return { liveLogs, connected }
}
