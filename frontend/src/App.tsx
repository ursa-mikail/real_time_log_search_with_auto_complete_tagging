import { useState, useEffect, useRef, useCallback } from 'react'
import { useAutocomplete } from './hooks/useAutocomplete'
import { useSearch } from './hooks/useSearch'
import { useSSE } from './hooks/useSSE'
import { useStats } from './hooks/useStats'
import { Log, SearchParams } from './lib/api'

// ─── Constants ────────────────────────────────────────────────────────────────

const LEVEL_CONFIG: Record<string, { bg: string; text: string; dot: string; border: string }> = {
  DEBUG: { bg: '#1a1f2e', text: '#7b8cde', dot: '#7b8cde', border: '#2a3050' },
  INFO:  { bg: '#0d1f18', text: '#00e5a0', dot: '#00e5a0', border: '#0d3025' },
  WARN:  { bg: '#1f1800', text: '#f5c842', dot: '#f5c842', border: '#3d3000' },
  ERROR: { bg: '#1f0808', text: '#ff4d4d', dot: '#ff4d4d', border: '#3d0f0f' },
  FATAL: { bg: '#2a0010', text: '#ff1a6b', dot: '#ff1a6b', border: '#5a0020' },
}

function levelConfig(level: string) {
  return LEVEL_CONFIG[level] || LEVEL_CONFIG.DEBUG
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const s = Math.floor(diff / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

// ─── Tag Pill ─────────────────────────────────────────────────────────────────

function TagPill({ tag, onClick, active }: { tag: string; onClick?: (t: string) => void; active?: boolean }) {
  return (
    <button
      onClick={() => onClick?.(tag)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '2px 8px',
        borderRadius: '4px',
        fontSize: '11px',
        fontFamily: 'JetBrains Mono, monospace',
        fontWeight: 500,
        background: active ? '#00e5a020' : '#ffffff08',
        color: active ? '#00e5a0' : '#8899aa',
        border: `1px solid ${active ? '#00e5a040' : '#ffffff10'}`,
        cursor: onClick ? 'pointer' : 'default',
        transition: 'all 0.15s',
        whiteSpace: 'nowrap',
      }}
      onMouseEnter={e => {
        if (onClick) {
          (e.target as HTMLElement).style.background = '#00e5a018'
          ;(e.target as HTMLElement).style.color = '#00e5a0'
          ;(e.target as HTMLElement).style.borderColor = '#00e5a030'
        }
      }}
      onMouseLeave={e => {
        if (onClick) {
          ;(e.target as HTMLElement).style.background = active ? '#00e5a020' : '#ffffff08'
          ;(e.target as HTMLElement).style.color = active ? '#00e5a0' : '#8899aa'
          ;(e.target as HTMLElement).style.borderColor = active ? '#00e5a040' : '#ffffff10'
        }
      }}
    >
      #{tag}
    </button>
  )
}

// ─── Level Badge ──────────────────────────────────────────────────────────────

function LevelBadge({ level }: { level: string }) {
  const cfg = levelConfig(level)
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      padding: '2px 8px',
      borderRadius: '3px',
      fontSize: '10px',
      fontFamily: 'JetBrains Mono, monospace',
      fontWeight: 700,
      letterSpacing: '0.08em',
      background: cfg.bg,
      color: cfg.text,
      border: `1px solid ${cfg.border}`,
      flexShrink: 0,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: cfg.dot, display: 'inline-block', flexShrink: 0 }} />
      {level}
    </span>
  )
}

// ─── Log Row ──────────────────────────────────────────────────────────────────

function LogRow({
  log, onTagClick, onServiceClick, isNew
}: {
  log: Log
  onTagClick: (t: string) => void
  onServiceClick: (s: string) => void
  isNew?: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const cfg = levelConfig(log.log_level)

  return (
    <div
      style={{
        borderLeft: `3px solid ${cfg.dot}`,
        background: isNew ? `${cfg.bg}cc` : '#0c0f1a',
        marginBottom: '2px',
        transition: 'all 0.3s',
        animation: isNew ? 'slideIn 0.3s ease' : undefined,
      }}
    >
      <div
        onClick={() => setExpanded(e => !e)}
        style={{
          display: 'grid',
          gridTemplateColumns: '90px 70px 150px 1fr auto',
          gap: '12px',
          alignItems: 'center',
          padding: '10px 14px',
          cursor: 'pointer',
          userSelect: 'none',
        }}
        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = '#ffffff05' }}
        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = '' }}
      >
        {/* Time */}
        <span style={{ fontSize: '11px', color: '#445566', fontFamily: 'JetBrains Mono, monospace', whiteSpace: 'nowrap' }}>
          {timeAgo(log.created_at)}
        </span>

        {/* Level */}
        <LevelBadge level={log.log_level} />

        {/* Service */}
        <button
          onClick={e => { e.stopPropagation(); onServiceClick(log.service_name) }}
          style={{
            background: 'none',
            border: 'none',
            color: '#a0b4cc',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '11px',
            cursor: 'pointer',
            textAlign: 'left',
            padding: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
          onMouseEnter={e => { (e.target as HTMLElement).style.color = '#00e5a0' }}
          onMouseLeave={e => { (e.target as HTMLElement).style.color = '#a0b4cc' }}
        >
          {log.service_name}
        </button>

        {/* Message */}
        <span style={{
          fontSize: '12px',
          color: '#c0cfe0',
          fontFamily: 'JetBrains Mono, monospace',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          {log.message}
        </span>

        {/* Tags + expand */}
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center', flexShrink: 0 }}>
          {log.tags.slice(0, 2).map(t => (
            <TagPill key={t} tag={t} onClick={e => { onTagClick(e) }} />
          ))}
          {log.tags.length > 2 && (
            <span style={{ fontSize: '10px', color: '#445566' }}>+{log.tags.length - 2}</span>
          )}
          <span style={{ color: '#334455', fontSize: '12px', marginLeft: '4px' }}>
            {expanded ? '▾' : '▸'}
          </span>
        </div>
      </div>

      {expanded && (
        <div style={{
          padding: '0 14px 14px 14px',
          borderTop: '1px solid #ffffff08',
        }}>
          {/* Full message */}
          <div style={{
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '12px',
            color: '#c0cfe0',
            padding: '10px 12px',
            background: '#080b14',
            borderRadius: '4px',
            marginBottom: '10px',
            wordBreak: 'break-all',
          }}>
            {log.message}
          </div>

          {/* Tags */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
            {log.tags.map(t => (
              <TagPill key={t} tag={t} onClick={onTagClick} />
            ))}
          </div>

          {/* Metadata */}
          {log.metadata && (
            <pre style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '11px',
              color: '#556677',
              background: '#080b14',
              padding: '10px 12px',
              borderRadius: '4px',
              overflow: 'auto',
              margin: 0,
              border: '1px solid #ffffff06',
            }}>
              {JSON.stringify(log.metadata, null, 2)}
            </pre>
          )}

          <div style={{ marginTop: '8px', fontSize: '10px', color: '#334455', fontFamily: 'JetBrains Mono, monospace' }}>
            ID #{log.id} · {new Date(log.created_at).toISOString()}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Stats Bar ────────────────────────────────────────────────────────────────

function StatsBar({ onLevelClick, activeLevel }: { onLevelClick: (l: string) => void; activeLevel: string }) {
  const stats = useStats()
  const levels = ['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL']

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '8px 20px',
      background: '#080b14',
      borderBottom: '1px solid #ffffff08',
      flexWrap: 'wrap',
    }}>
      <span style={{ fontSize: '10px', color: '#334455', fontFamily: 'JetBrains Mono, monospace', marginRight: '4px' }}>
        LAST 24H
      </span>
      {levels.map(lvl => {
        const cfg = levelConfig(lvl)
        const count = stats?.level_counts?.[lvl] ?? '—'
        const isActive = activeLevel === lvl
        return (
          <button
            key={lvl}
            onClick={() => onLevelClick(isActive ? '' : lvl)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '4px',
              background: isActive ? cfg.bg : 'transparent',
              border: `1px solid ${isActive ? cfg.border : '#ffffff10'}`,
              color: isActive ? cfg.text : '#556677',
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '11px',
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
          >
            <span style={{ width: 5, height: 5, borderRadius: '50%', background: cfg.dot }} />
            {lvl}
            <span style={{ fontWeight: 700, color: isActive ? cfg.text : '#778899' }}>{count}</span>
          </button>
        )
      })}
      {stats && (
        <span style={{ marginLeft: 'auto', fontSize: '10px', color: '#334455', fontFamily: 'JetBrains Mono, monospace' }}>
          {stats.total_logs.toLocaleString()} total logs
        </span>
      )}
    </div>
  )
}

// ─── Live Feed Ticker ─────────────────────────────────────────────────────────

function LiveTicker({ logs, connected, onTagClick }: { logs: Log[]; connected: boolean; onTagClick: (t: string) => void }) {
  const newest = logs[0]
  if (!newest) return null
  const cfg = levelConfig(newest.log_level)

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      padding: '6px 20px',
      background: '#050810',
      borderBottom: '1px solid #ffffff06',
      overflow: 'hidden',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
        <span style={{
          width: 7, height: 7, borderRadius: '50%',
          background: connected ? '#00e5a0' : '#ff4d4d',
          boxShadow: connected ? '0 0 8px #00e5a0' : '0 0 8px #ff4d4d',
          display: 'inline-block',
          animation: connected ? 'pulse 2s infinite' : undefined,
        }} />
        <span style={{ fontSize: '9px', color: connected ? '#00e5a0' : '#ff4d4d', fontFamily: 'JetBrains Mono, monospace', letterSpacing: '0.1em' }}>
          {connected ? 'LIVE' : 'OFFLINE'}
        </span>
      </div>
      <LevelBadge level={newest.log_level} />
      <span style={{ fontSize: '10px', color: '#445566', fontFamily: 'JetBrains Mono, monospace', flexShrink: 0 }}>
        {newest.service_name}
      </span>
      <span style={{
        fontSize: '11px',
        color: cfg.text,
        fontFamily: 'JetBrains Mono, monospace',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}>
        {newest.message}
      </span>
      {newest.tags.slice(0, 2).map(t => <TagPill key={t} tag={t} onClick={onTagClick} />)}
    </div>
  )
}

// ─── Search Bar ───────────────────────────────────────────────────────────────

function SearchBar({
  value, onChange, onSelectTag, onSelectService, onClear
}: {
  value: string
  onChange: (v: string) => void
  onSelectTag: (t: string) => void
  onSelectService: (s: string) => void
  onClear: () => void
}) {
  const [focused, setFocused] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const { result } = useAutocomplete(value, focused)
  const hasResults = result.tags.length > 0 || result.services.length > 0

  useEffect(() => {
    setShowDropdown(focused && hasResults)
  }, [focused, hasResults])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        !inputRef.current?.contains(e.target as Node) &&
        !dropdownRef.current?.contains(e.target as Node)
      ) {
        setShowDropdown(false)
        setFocused(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <div style={{ position: 'relative', flex: 1 }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '0 16px',
        background: focused ? '#0d1220' : '#080b14',
        border: `1px solid ${focused ? '#00e5a040' : '#ffffff12'}`,
        borderRadius: '6px',
        transition: 'all 0.2s',
        boxShadow: focused ? '0 0 0 3px #00e5a010' : 'none',
      }}>
        <span style={{ color: '#334455', fontSize: '14px' }}>⌖</span>
        <input
          ref={inputRef}
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => { setFocused(true); setShowDropdown(hasResults) }}
          placeholder="Search logs, tags, services…"
          style={{
            flex: 1,
            background: 'none',
            border: 'none',
            outline: 'none',
            color: '#c0cfe0',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '13px',
            padding: '12px 0',
          }}
        />
        {value && (
          <button
            onClick={onClear}
            style={{
              background: 'none',
              border: 'none',
              color: '#445566',
              cursor: 'pointer',
              fontSize: '16px',
              padding: '0 4px',
            }}
          >×</button>
        )}
        <span style={{ fontSize: '10px', color: '#223344', fontFamily: 'JetBrains Mono, monospace', flexShrink: 0 }}>
          ⌘K
        </span>
      </div>

      {/* Dropdown */}
      {showDropdown && (
        <div
          ref={dropdownRef}
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            background: '#0c0f1a',
            border: '1px solid #ffffff14',
            borderRadius: '6px',
            overflow: 'hidden',
            zIndex: 100,
            boxShadow: '0 16px 40px #00000080',
          }}
        >
          {result.services.length > 0 && (
            <div>
              <div style={{ padding: '8px 14px 4px', fontSize: '9px', color: '#334455', fontFamily: 'JetBrains Mono, monospace', letterSpacing: '0.15em' }}>
                SERVICES
              </div>
              {result.services.map(s => (
                <div
                  key={s}
                  onMouseDown={() => { onSelectService(s); setShowDropdown(false) }}
                  style={{
                    padding: '8px 14px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: '12px',
                    color: '#a0b4cc',
                  }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = '#ffffff06' }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = '' }}
                >
                  <span style={{ color: '#334455' }}>◈</span>
                  {s}
                </div>
              ))}
            </div>
          )}

          {result.tags.length > 0 && (
            <div>
              <div style={{ padding: '8px 14px 4px', fontSize: '9px', color: '#334455', fontFamily: 'JetBrains Mono, monospace', letterSpacing: '0.15em', borderTop: result.services.length > 0 ? '1px solid #ffffff08' : 'none' }}>
                TAGS
              </div>
              <div style={{ padding: '6px 14px 10px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {result.tags.map(t => (
                  <div
                    key={t}
                    onMouseDown={() => { onSelectTag(t); setShowDropdown(false) }}
                  >
                    <TagPill tag={t} onClick={() => { onSelectTag(t); setShowDropdown(false) }} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Active Filter Pills ──────────────────────────────────────────────────────

function ActiveFilters({
  service, tag, level, onRemoveService, onRemoveTag, onRemoveLevel
}: {
  service: string; tag: string; level: string
  onRemoveService: () => void; onRemoveTag: () => void; onRemoveLevel: () => void
}) {
  const items = [
    service && { label: `service: ${service}`, onRemove: onRemoveService },
    tag && { label: `tag: #${tag}`, onRemove: onRemoveTag },
    level && { label: `level: ${level}`, onRemove: onRemoveLevel },
  ].filter(Boolean) as { label: string; onRemove: () => void }[]

  if (items.length === 0) return null

  return (
    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ fontSize: '10px', color: '#334455', fontFamily: 'JetBrains Mono, monospace' }}>Filters:</span>
      {items.map(item => (
        <div
          key={item.label}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            padding: '3px 8px',
            background: '#00e5a012',
            border: '1px solid #00e5a030',
            borderRadius: '4px',
            fontSize: '11px',
            color: '#00e5a0',
            fontFamily: 'JetBrains Mono, monospace',
          }}
        >
          {item.label}
          <button
            onClick={item.onRemove}
            style={{ background: 'none', border: 'none', color: '#00e5a060', cursor: 'pointer', padding: 0, fontSize: '14px', lineHeight: 1 }}
          >×</button>
        </div>
      ))}
    </div>
  )
}

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyState({ query }: { query: string }) {
  return (
    <div style={{ textAlign: 'center', padding: '80px 20px', color: '#334455' }}>
      <div style={{ fontSize: '40px', marginBottom: '16px', opacity: 0.4 }}>⌖</div>
      <div style={{ fontFamily: 'Syne, sans-serif', fontSize: '18px', color: '#445566', marginBottom: '8px' }}>
        No logs found
      </div>
      <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', color: '#2a3545' }}>
        {query ? `No results for "${query}"` : 'Try adjusting your filters'}
      </div>
    </div>
  )
}

// ─── Pagination ───────────────────────────────────────────────────────────────

function Pagination({ page, total, perPage, onChange }: { page: number; total: number; perPage: number; onChange: (p: number) => void }) {
  const totalPages = Math.ceil(total / perPage)
  if (totalPages <= 1) return null

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '20px', borderTop: '1px solid #ffffff08' }}>
      <button
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        style={{
          padding: '6px 14px',
          background: '#0c0f1a',
          border: '1px solid #ffffff12',
          borderRadius: '4px',
          color: page <= 1 ? '#223344' : '#c0cfe0',
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '12px',
          cursor: page <= 1 ? 'not-allowed' : 'pointer',
        }}
      >← prev</button>

      <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', color: '#556677' }}>
        {page} / {totalPages} ({total.toLocaleString()} logs)
      </span>

      <button
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        style={{
          padding: '6px 14px',
          background: '#0c0f1a',
          border: '1px solid #ffffff12',
          borderRadius: '4px',
          color: page >= totalPages ? '#223344' : '#c0cfe0',
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '12px',
          cursor: page >= totalPages ? 'not-allowed' : 'pointer',
        }}
      >next →</button>
    </div>
  )
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [query, setQuery] = useState('')
  const [activeLevel, setActiveLevel] = useState('')
  const [activeService, setActiveService] = useState('')
  const [activeTag, setActiveTag] = useState('')
  const [page, setPage] = useState(1)
  const [newLogIds, setNewLogIds] = useState<Set<number>>(new Set())

  const searchParams: SearchParams = {
    q: query || undefined,
    level: activeLevel || undefined,
    service: activeService || undefined,
    tag: activeTag || undefined,
    page,
    per_page: 25,
  }

  const { data, loading } = useSearch(searchParams)
  const { liveLogs, connected } = useSSE(30)

  // highlight new logs briefly
  useEffect(() => {
    if (liveLogs.length === 0) return
    const id = liveLogs[0].id
    setNewLogIds(prev => new Set([...prev, id]))
    const t = setTimeout(() => {
      setNewLogIds(prev => { const n = new Set(prev); n.delete(id); return n })
    }, 3000)
    return () => clearTimeout(t)
  }, [liveLogs[0]?.id])

  const handleTagClick = useCallback((t: string) => {
    setActiveTag(t)
    setPage(1)
  }, [])

  const handleServiceClick = useCallback((s: string) => {
    setActiveService(s)
    setPage(1)
  }, [])

  const handleLevelClick = useCallback((l: string) => {
    setActiveLevel(l)
    setPage(1)
  }, [])

  const clearAll = () => {
    setQuery('')
    setActiveLevel('')
    setActiveService('')
    setActiveTag('')
    setPage(1)
  }

  // Keyboard shortcut: Cmd/Ctrl+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        document.querySelector<HTMLInputElement>('input')?.focus()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return (
    <div style={{
      minHeight: '100vh',
      background: '#060810',
      color: '#c0cfe0',
      fontFamily: 'JetBrains Mono, monospace',
    }}>
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(-8px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: #060810; }
        ::-webkit-scrollbar-thumb { background: #1a2030; border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: #2a3550; }
      `}</style>

      {/* ── Header ── */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        padding: '14px 20px',
        borderBottom: '1px solid #ffffff0a',
        background: '#07090f',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
          <span style={{ fontSize: '20px', color: '#00e5a0' }}>⌖</span>
          <span style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: '17px', color: '#e0eeff', letterSpacing: '-0.01em' }}>
            Log<span style={{ color: '#00e5a0' }}>Forge</span>
          </span>
          <span style={{
            fontSize: '9px',
            color: '#334455',
            fontFamily: 'JetBrains Mono, monospace',
            background: '#0c0f1a',
            border: '1px solid #1a2030',
            padding: '2px 6px',
            borderRadius: '3px',
            letterSpacing: '0.1em',
          }}>INTERNAL</span>
        </div>

        <SearchBar
          value={query}
          onChange={v => { setQuery(v); setPage(1) }}
          onSelectTag={t => { setActiveTag(t); setQuery(''); setPage(1) }}
          onSelectService={s => { setActiveService(s); setQuery(''); setPage(1) }}
          onClear={clearAll}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: connected ? '#00e5a0' : '#ff4d4d', boxShadow: connected ? '0 0 6px #00e5a0' : 'none' }} />
          <span style={{ fontSize: '10px', color: '#334455' }}>{connected ? 'Live' : 'Offline'}</span>
        </div>
      </header>

      {/* ── Stats Bar ── */}
      <StatsBar onLevelClick={handleLevelClick} activeLevel={activeLevel} />

      {/* ── Live Ticker ── */}
      <LiveTicker logs={liveLogs} connected={connected} onTagClick={handleTagClick} />

      {/* ── Active Filters ── */}
      {(activeService || activeTag || activeLevel) && (
        <div style={{ padding: '10px 20px', borderBottom: '1px solid #ffffff06', display: 'flex', gap: '10px', alignItems: 'center' }}>
          <ActiveFilters
            service={activeService}
            tag={activeTag}
            level={activeLevel}
            onRemoveService={() => { setActiveService(''); setPage(1) }}
            onRemoveTag={() => { setActiveTag(''); setPage(1) }}
            onRemoveLevel={() => { setActiveLevel(''); setPage(1) }}
          />
          <button
            onClick={clearAll}
            style={{
              marginLeft: 'auto',
              background: 'none',
              border: '1px solid #ffffff12',
              borderRadius: '4px',
              color: '#445566',
              fontSize: '10px',
              fontFamily: 'JetBrains Mono, monospace',
              padding: '4px 10px',
              cursor: 'pointer',
            }}
          >
            clear all
          </button>
        </div>
      )}

      {/* ── Column Headers ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '90px 70px 150px 1fr auto',
        gap: '12px',
        padding: '8px 14px',
        borderBottom: '1px solid #ffffff06',
        fontSize: '9px',
        color: '#2a3545',
        letterSpacing: '0.12em',
        fontFamily: 'JetBrains Mono, monospace',
      }}>
        <span>TIME</span>
        <span>LEVEL</span>
        <span>SERVICE</span>
        <span>MESSAGE</span>
        <span>TAGS</span>
      </div>

      {/* ── Log Results ── */}
      <main style={{ position: 'relative', minHeight: '400px' }}>
        {loading && (
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0,
            height: '2px',
            background: 'linear-gradient(90deg, transparent, #00e5a0, transparent)',
            animation: 'slideIn 0.4s ease',
          }} />
        )}

        {!loading && data?.logs?.length === 0 && (
          <EmptyState query={query} />
        )}

        {data?.logs?.map(log => (
          <LogRow
            key={log.id}
            log={log}
            onTagClick={handleTagClick}
            onServiceClick={handleServiceClick}
            isNew={newLogIds.has(log.id)}
          />
        ))}

        {data && (
          <Pagination
            page={page}
            total={data.total}
            perPage={data.per_page}
            onChange={p => setPage(p)}
          />
        )}
      </main>

      {/* ── Footer ── */}
      <footer style={{
        padding: '16px 20px',
        borderTop: '1px solid #ffffff06',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        fontSize: '10px',
        color: '#1e2a38',
        fontFamily: 'JetBrains Mono, monospace',
      }}>
        <span>LogForge · Internal Tool</span>
        <span>Go + PostgreSQL · SSE · 10s autocomplete cache</span>
        <span>⌘K to focus search</span>
      </footer>
    </div>
  )
}
