import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { searchRepos, suggestSearch } from '../services/api.js'
import RepoCard from '../components/RepoCard.jsx'
import PreviewModal from '../components/PreviewModal.jsx'

const LANG_OPTIONS = [
  { label: 'All',        value: '' },
  { label: 'Python',     value: 'Python',     color: '#3572A5' },
  { label: 'JavaScript', value: 'JavaScript', color: '#f1e05a' },
  { label: 'TypeScript', value: 'TypeScript', color: '#3178c6' },
  { label: 'Go',         value: 'Go',         color: '#00ADD8' },
  { label: 'Rust',       value: 'Rust',       color: '#CE4221' },
  { label: 'Java',       value: 'Java',       color: '#b07219' },
  { label: 'C++',        value: 'C++',        color: '#f34b7d' },
]

/* ── Autocomplete Suggestion Row ─────────────── */
function SuggestionRow({ item, onSelect }) {
  const [hov, setHov] = useState(false)
  return (
    <div
      onMouseDown={() => onSelect(item)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '9px 14px', cursor: 'pointer',
        background: hov ? 'rgba(0,212,255,.06)' : 'transparent',
        transition: 'background .1s',
      }}
    >
      <span style={{ fontSize: 13, flexShrink: 0 }}>⑂</span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 600 }} className="truncate">
          {item.label}
        </div>
        {item.sublabel && (
          <div style={{ fontSize: 11, color: 'var(--text3)' }} className="truncate">{item.sublabel}</div>
        )}
      </div>
      <div style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--text3)', flexShrink: 0 }}>
        ★ {item.stars >= 1000 ? (item.stars / 1000).toFixed(1) + 'k' : item.stars}
      </div>
    </div>
  )
}

/* ── Autocomplete Dropdown (repos only) ─────── */
function SuggestionDropdown({ suggestions, onSelect, visible }) {
  const repos = suggestions.filter(s => s.type === 'repo')
  if (!visible || repos.length === 0) return null

  return (
    <div style={{
      position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
      background: 'var(--bg2)', border: '1px solid rgba(0,212,255,.2)',
      borderRadius: 12, overflow: 'hidden', zIndex: 999,
      boxShadow: '0 16px 48px rgba(0,0,0,.6)',
    }}>
      <div style={{
        fontSize: 9, fontFamily: 'var(--mono)', letterSpacing: '1.5px',
        textTransform: 'uppercase', color: 'var(--text3)',
        padding: '8px 14px 4px', background: 'rgba(0,0,0,.2)'
      }}>
        📦 Repositories
      </div>
      {repos.map((s, i) => <SuggestionRow key={'r' + i} item={s} onSelect={onSelect} />)}
    </div>
  )
}

export default function ReposPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState(params.get('q') || '')
  const [lang, setLang] = useState(params.get('lang') || '')
  const [repos, setRepos] = useState([])
  const [loading, setLoading] = useState(false)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(null)
  const [suggestions, setSuggestions] = useState([])
  const [showDrop, setShowDrop] = useState(false)
  const [error, setError] = useState(null)

  const inputRef = useRef(null)
  const debRef = useRef(null)
  const sugRef = useRef(null)
  const wrapRef = useRef(null)

  useEffect(() => {
    const q = params.get('q') || ''
    const l = params.get('lang') || ''
    setQuery(q)
    setLang(l)
    setPage(1)
    if (q.trim()) runSearch(q, l, 1, true)
    else {
      setRepos([])
      setTotal(0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  useEffect(() => {
    const h = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setShowDrop(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  useEffect(() => { inputRef.current?.focus() }, [])

  const fetchSuggestions = useCallback(async (q) => {
    if (!q.trim() || q.length < 2) { setSuggestions([]); return }
    try {
      const data = await suggestSearch(q)
      setSuggestions(data.suggestions || [])
      setShowDrop(true)
    } catch {
      setSuggestions([])
    }
  }, [])

  const doSearch = useCallback(async (q, l, p = 1, reset = false) => {
    if (!q.trim()) { setRepos([]); setTotal(0); setLoading(false); return }
    setLoading(true)
    setError(null)
    try {
      const data = await searchRepos(q, l, p)
      setRepos(reset ? (data.items || []) : (prev => [...prev, ...(data.items || [])]))
      setTotal(data.total_count || 0)
    } catch (err) {
      setError(err.response?.data?.detail || 'Search failed.')
    } finally {
      setLoading(false)
    }
  }, [])

  async function runSearch(q, l, p = 1, reset = false) {
    await doSearch(q, l, p, reset)
  }

  function onSubmit(e) {
    e.preventDefault()
    clearTimeout(debRef.current)
    clearTimeout(sugRef.current)
    setShowDrop(false)
    setPage(1)
    setParams({ q: query, lang })
  }

  function loadMore() {
    const next = page + 1
    setPage(next)
    runSearch(query, lang, next, false)
  }

  const handleInput = (e) => {
    const v = e.target.value
    setQuery(v)
    setPage(1)
    clearTimeout(debRef.current)
    clearTimeout(sugRef.current)
    sugRef.current = setTimeout(() => fetchSuggestions(v), 260)
    debRef.current = setTimeout(() => doSearch(v, lang, 1, true), 500)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') { setShowDrop(false); return }
    if (e.key === 'Enter') {
      setShowDrop(false)
      clearTimeout(debRef.current)
      clearTimeout(sugRef.current)
      setPage(1)
      setParams({ q: query, lang })
    }
  }

  const handleSuggestionSelect = (item) => {
    setShowDrop(false)
    if (item.type === 'repo') {
      setQuery(item.repo)
      setParams({ q: item.repo, lang })
      doSearch(item.repo, lang, 1, true)
    }
  }

  const handleLang = (l) => {
    setLang(l)
    setPage(1)
    if (query) doSearch(query, l, 1, true)
    setParams({ q: query, lang: l })
  }

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', padding: '24px' }}>
      <h2 style={{ marginBottom: 14 }}>Repositories</h2>

      <div ref={wrapRef} style={{ position: 'relative', maxWidth: 540, margin: '0 0 16px 0' }}>
        <span style={{ position: 'absolute', left: 18, top: '50%', transform: 'translateY(-50%)', fontSize: 16, pointerEvents: 'none' }}>🔍</span>
        <input
          ref={inputRef}
          value={query}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          onFocus={() => { if (suggestions.length) setShowDrop(true) }}
          placeholder="Search repos..."
          style={{
            width: '100%',
            padding: '16px 20px 16px 50px',
            background: 'var(--bg2)',
            border: '1px solid var(--border2)',
            borderRadius: 14,
            color: 'var(--text)',
            fontFamily: 'var(--sans)',
            fontSize: 15,
            outline: 'none',
            transition: 'border-color .2s,box-shadow .2s',
            boxShadow: '0 8px 32px rgba(0,0,0,.3)',
          }}
          onBlur={(e) => {
            e.target.style.borderColor = 'var(--border2)'
            e.target.style.boxShadow = '0 8px 32px rgba(0,0,0,.3)'
          }}
        />
        <SuggestionDropdown suggestions={suggestions} onSelect={handleSuggestionSelect} visible={showDrop} />
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        {LANG_OPTIONS.map(opt => (
          <button
            key={opt.value}
            onClick={() => handleLang(opt.value)}
            style={{
              padding: '6px 16px',
              borderRadius: 20,
              border: `1px solid ${lang === opt.value ? 'rgba(0,212,255,.4)' : 'var(--border)'}`,
              background: lang === opt.value ? 'rgba(0,212,255,.08)' : 'transparent',
              color: lang === opt.value ? 'var(--accent)' : 'var(--text2)',
              fontFamily: 'var(--mono)',
              fontSize: 11,
              cursor: 'pointer',
              transition: 'all .15s',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            {opt.color && <span style={{ width: 7, height: 7, borderRadius: '50%', background: opt.color }} />}
            {opt.label}
          </button>
        ))}
      </div>

      {error && (
        <div style={{
          maxWidth: 600,
          margin: '0 auto 24px',
          padding: '12px 16px',
          background: 'rgba(239,68,68,.08)',
          border: '1px solid rgba(239,68,68,.25)',
          borderRadius: 10,
          color: 'var(--red)',
          fontSize: 13,
          fontFamily: 'var(--mono)',
          textAlign: 'center',
        }}>
          ⚠ {error}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))', gap: 16 }}>
        {repos.map((r, i) => <RepoCard key={`${r.id}-${i}`} repo={r} onClick={setSelected} />)}
      </div>

      {loading && <p style={{ marginTop: 14, color: 'var(--text2)' }}>Loading...</p>}
      {!loading && query && repos.length === 0 && <p style={{ color: 'var(--text2)' }}>No repositories found.</p>}

      {!loading && repos.length > 0 && repos.length < total && repos.length < 60 && (
        <div style={{ marginTop: 24 }}>
          <button
            onClick={loadMore}
            style={{
              padding: '10px 20px',
              borderRadius: 10,
              border: '1px solid var(--border2)',
              background: 'transparent',
              color: 'var(--text)',
            }}
          >
            Load more
          </button>
        </div>
      )}

      {selected && <PreviewModal repo={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
