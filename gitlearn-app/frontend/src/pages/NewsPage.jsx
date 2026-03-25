import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { searchNews, suggestSearch } from '../services/api.js'

const PLACEHOLDER_IMG = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><rect fill="%230d1018" width="240" height="160"/><text x="120" y="86" font-size="36" text-anchor="middle" fill="%233d4460">📰</text></svg>'

function NewsCard({ article }) {
  const navigate = useNavigate()
  const PLACEHOLDER_ICON = '📰'
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => { setImgFailed(false) }, [article?.url])
  const openNews = () => {
    const id = btoa(encodeURIComponent(article.url)).replace(/=/g, '')
    try { localStorage.setItem(`news_${id}`, JSON.stringify(article)) } catch {}
    navigate(`/news/${id}`)
  }

  return (
    <div
      onClick={openNews}
      style={{
        background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14,
        overflow: 'hidden', cursor: 'pointer', transition: 'all .2s ease',
        display: 'grid', gridTemplateRows: '3fr 2fr', aspectRatio: '4 / 5',
      }}
    >
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        {!article.image || imgFailed ? (
          <img
            src={PLACEHOLDER_IMG}
            alt=""
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
        ) : (
          <img
            src={article.image}
            alt=""
            loading="lazy"
            onError={() => setImgFailed(true)}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        )}
        <div style={{
          position: 'absolute', top: 8, left: 8, background: 'rgba(0,0,0,.65)',
          borderRadius: 6, padding: '3px 8px', fontSize: 9, fontFamily: 'var(--mono)',
          color: 'var(--accent)', letterSpacing: '1px', textTransform: 'uppercase',
        }}>{article.source}</div>
      </div>
      <div style={{ padding: '10px 12px 12px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div style={{
          fontSize: 12, fontWeight: 700, color: 'var(--text)', lineHeight: 1.4,
          overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
        }}>{article.title}</div>
        <div style={{ marginTop: 8, fontSize: 9, color: 'var(--text3)', fontFamily: 'var(--mono)' }}>Read article →</div>
      </div>
    </div>
  )
}

export default function NewsPage() {
  const [params, setParams] = useSearchParams()
  const DEFAULT_QUERY = 'technology'
  const [query, setQuery] = useState(params.get('q') || DEFAULT_QUERY)
  const [news, setNews] = useState([])
  const [loading, setLoading] = useState(false)
  const [suggestions, setSuggestions] = useState([])
  const [showDrop, setShowDrop] = useState(false)
  const [error, setError] = useState(null)

  const inputRef = useRef(null)
  const debRef = useRef(null)
  const sugRef = useRef(null)
  const wrapRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    const q = params.get('q')
    const effective = q && q.trim() ? q : DEFAULT_QUERY
    setQuery(effective)
    loadNews(effective)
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
      setSuggestions((data.suggestions || []).filter(s => s.type === 'news'))
      setShowDrop(true)
    } catch {
      setSuggestions([])
    }
  }, [])

  async function loadNews(q) {
    setLoading(true)
    setError(null)
    try {
      const data = await searchNews(q)
      setNews(data.items || [])
    } finally {
      setLoading(false)
    }
  }

  function onSubmit(e) {
    e.preventDefault()
    clearTimeout(debRef.current)
    clearTimeout(sugRef.current)
    setShowDrop(false)
    setParams({ q: query })
  }

  const doSearch = useCallback(async (q) => {
    if (!q.trim()) { setNews([]); return }
    await loadNews(q)
  }, [])

  const handleInput = (e) => {
    const v = e.target.value
    setQuery(v)
    clearTimeout(debRef.current)
    clearTimeout(sugRef.current)
    sugRef.current = setTimeout(() => fetchSuggestions(v), 260)
    debRef.current = setTimeout(() => doSearch(v), 500)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') { setShowDrop(false); return }
    if (e.key === 'Enter') {
      setShowDrop(false)
      clearTimeout(debRef.current)
      clearTimeout(sugRef.current)
      setParams({ q: query })
    }
  }

  function handleSuggestionSelect(item) {
    setShowDrop(false)
    const id = btoa(encodeURIComponent(item.url)).replace(/=/g, '')
    try {
      localStorage.setItem(`news_${id}`, JSON.stringify({ title: item.label, url: item.url, source: item.source, image: item.image, summary: '' }))
    } catch {}
    navigate(`/news/${id}`)
  }

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', padding: '24px' }}>
      <h2 style={{ marginBottom: 14 }}>News</h2>
      <div ref={wrapRef} style={{ position: 'relative', maxWidth: 540, margin: '0 0 16px 0' }}>
        <span style={{ position: 'absolute', left: 18, top: '50%', transform: 'translateY(-50%)', fontSize: 16, pointerEvents: 'none' }}>🔍</span>
        <input
          ref={inputRef}
          value={query}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          onFocus={() => { if (suggestions.length) setShowDrop(true) }}
          placeholder="Search news..."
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

        {showDrop && suggestions.length > 0 && (
          <div style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            background: 'var(--bg2)',
            border: '1px solid rgba(0,212,255,.2)',
            borderRadius: 12,
            overflow: 'hidden',
            zIndex: 999,
            boxShadow: '0 16px 48px rgba(0,0,0,.6)',
          }}>
            <div style={{
              fontSize: 9, fontFamily: 'var(--mono)', letterSpacing: '1.5px',
              textTransform: 'uppercase', color: 'var(--text3)',
              padding: '8px 14px 4px', background: 'rgba(0,0,0,.2)',
            }}>
              📰 News
            </div>
            {suggestions.slice(0, 8).map((s, i) => (
              <div
                key={'n' + i}
                onMouseDown={() => handleSuggestionSelect(s)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '9px 14px', cursor: 'pointer',
                }}
              >
                {s.image ? (
                  <img
                    src={s.image}
                    alt=""
                    style={{ width: 36, height: 26, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }}
                    onError={e => { e.currentTarget.style.display = 'none' }}
                  />
                ) : (
                  <span style={{ fontSize: 13, flexShrink: 0 }}>📰</span>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.35 }} className="truncate">{s.label}</div>
                  <div style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--accent)', marginTop: 2 }}>{s.source}</div>
                </div>
                <span style={{ fontSize: 10, color: 'var(--text3)', flexShrink: 0 }}>↗</span>
              </div>
            ))}
          </div>
        )}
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

      {loading && <p style={{ color: 'var(--text2)' }}>Loading news...</p>}
      {!loading && (
        <div className="news-grid">
          {news.map((a, i) => <NewsCard key={i} article={a} />)}
        </div>
      )}
    </div>
  )
}
