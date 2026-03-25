import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { searchRepos, searchNews } from '../services/api.js'
import RepoCard from '../components/RepoCard.jsx'
import PreviewModal from '../components/PreviewModal.jsx'

/* ── News Card ─────────────────────────────────────────── */
function NewsCard({ article }) {
  const PLACEHOLDER =
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><rect fill="%230d1018" width="240" height="160"/><text x="120" y="86" font-size="36" text-anchor="middle" fill="%233d4460">📰</text></svg>'
  const PLACEHOLDER_ICON = '📰'
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => { setImgFailed(false) }, [article?.url])

  return (
    <a
      href={article.url}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: 'grid',
        gridTemplateRows: '3fr 2fr',
        aspectRatio: '4 / 5',
        background: 'var(--card)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        overflow: 'hidden',
        cursor: 'pointer',
        transition: 'all .22s ease',
        textDecoration: 'none',
        color: 'inherit',
        minHeight: 0,
      }}
      onMouseEnter={e => {
        e.currentTarget.style.borderColor = 'rgba(0,212,255,.25)'
        e.currentTarget.style.transform = 'translateY(-2px)'
        e.currentTarget.style.boxShadow = '0 10px 36px rgba(0,0,0,.45)'
      }}
      onMouseLeave={e => {
        e.currentTarget.style.borderColor = 'var(--border)'
        e.currentTarget.style.transform = 'translateY(0)'
        e.currentTarget.style.boxShadow = 'none'
      }}
    >
      <div style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
      }}>
        {!article.image || imgFailed ? (
          <img
            src={PLACEHOLDER}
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
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%', height: '100%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
        )}
        <div style={{
          position: 'absolute', top: 8, left: 8,
          background: 'rgba(0,0,0,.65)',
          borderRadius: 6, padding: '3px 8px',
          fontSize: 9, fontFamily: 'var(--mono)',
          color: 'var(--accent)', letterSpacing: '1px',
          textTransform: 'uppercase',
        }}>{article.source}</div>
      </div>

      <div style={{
        padding: '10px 12px 12px',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 8,
      }}>
        <div style={{
          fontSize: 12, fontWeight: 700, color: 'var(--text)',
          lineHeight: 1.4, overflow: 'hidden',
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
        }}>
          {article.title}
        </div>
        <div style={{
          fontSize: 9, color: 'var(--text3)',
          fontFamily: 'var(--mono)', display: 'flex',
          alignItems: 'center', gap: 6,
        }}>
          <span style={{ width: 4, height: 4, borderRadius: '50%', background: 'var(--accent)', opacity: .6 }} />
          Open article →
        </div>
      </div>
    </a>
  )
}

/* ── Loading skeleton ──────────────────────────────────── */
function SkeletonCard({ type }) {
  if (type === 'news') {
    return (
      <div style={{
        background: 'var(--card)', border: '1px solid var(--border)',
        borderRadius: 14, overflow: 'hidden',
      }}>
        <div className="skeleton" style={{ width: '100%', aspectRatio: '1 / 1' }} />
        <div style={{ padding: '10px 12px 12px' }}>
          <div className="skeleton" style={{ height: 12, width: '95%', marginBottom: 8 }} />
          <div className="skeleton" style={{ height: 12, width: '70%', marginBottom: 10 }} />
          <div className="skeleton" style={{ height: 9, width: '45%' }} />
        </div>
      </div>
    )
  }
  return (
    <div style={{
      background: 'var(--card)', border: '1px solid var(--border)',
      borderRadius: 14, padding: 20, height: 180,
    }}>
      <div className="skeleton" style={{ height: 16, width: '60%', marginBottom: 10 }} />
      <div className="skeleton" style={{ height: 12, width: '90%', marginBottom: 8 }} />
      <div className="skeleton" style={{ height: 12, width: '75%', marginBottom: 24 }} />
      <div className="skeleton" style={{ height: 8, width: '40%', marginBottom: 8 }} />
      <div className="skeleton" style={{ height: 1, width: '100%', marginBottom: 12 }} />
      <div className="skeleton" style={{ height: 10, width: '50%' }} />
    </div>
  )
}

/* ── Main Library Page ─────────────────────────────────── */
export default function LibraryPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate   = useNavigate()
  const q          = searchParams.get('q') || ''
  const filterParam = searchParams.get('filter') || 'all'

  const [query,      setQuery]      = useState(q)
  const [filter,     setFilter]     = useState(filterParam) // all | repos | news
  const [repos,      setRepos]      = useState([])
  const [news,       setNews]       = useState([])
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState(null)
  const [totalRepos, setTotalRepos] = useState(0)
  const [page,       setPage]       = useState(1)
  const [selected,   setSelected]   = useState(null)
  const inputRef   = useRef(null)
  const debounce   = useRef(null)

  const doSearch = useCallback(async (searchQ, searchFilter, p = 1) => {
    if (!searchQ.trim()) return
    setLoading(true); setError(null)
    try {
      const tasks = []
      if (searchFilter !== 'news') tasks.push(searchRepos(searchQ, '', p))
      else tasks.push(Promise.resolve({ items: [], total_count: 0 }))

      if (searchFilter !== 'repos') tasks.push(searchNews(searchQ))
      else tasks.push(Promise.resolve({ items: [] }))

      const [repoData, newsData] = await Promise.all(tasks)
      setRepos(p === 1 ? repoData.items : prev => [...prev, ...repoData.items])
      setTotalRepos(repoData.total_count || 0)
      setNews(newsData.items || [])
    } catch (err) {
      setError(err.response?.data?.detail || 'Search failed.')
    } finally {
      setLoading(false)
    }
  }, [])

  // Run search when query/filter in URL changes
  useEffect(() => {
    const qp = searchParams.get('q') || ''
    const fp = searchParams.get('filter') || 'all'
    setQuery(qp)
    setFilter(fp)
    setPage(1)
    if (qp) doSearch(qp, fp, 1)
  }, [searchParams]) // eslint-disable-line

  const handleInput = (e) => {
    const v = e.target.value
    setQuery(v)
    clearTimeout(debounce.current)
    debounce.current = setTimeout(() => {
      setPage(1)
      setSearchParams({ q: v, filter })
    }, 400)
  }

  const handleEnter = (e) => {
    if (e.key === 'Enter') {
      clearTimeout(debounce.current)
      setSearchParams({ q: query, filter })
    }
  }

  const switchFilter = (f) => {
    setFilter(f)
    setPage(1)
    setSearchParams({ q: query, filter: f })
  }

  const loadMore = () => {
    const next = page + 1
    setPage(next)
    doSearch(query, filter, next)
  }

  const totalResults =
    (filter === 'all'   ? repos.length + news.length  :
     filter === 'repos' ? repos.length :
     news.length)

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '32px 24px 64px' }}>

      {/* ── Search bar + filters ── */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Search input */}
          <div style={{ position: 'relative', flex: '1 1 300px', maxWidth: 600 }}>
            <span style={{
              position: 'absolute', left: 14, top: '50%',
              transform: 'translateY(-50%)', fontSize: 15, pointerEvents: 'none',
            }}>🔍</span>
            <input
              ref={inputRef}
              value={query}
              onChange={handleInput}
              onKeyDown={handleEnter}
              placeholder="Search repositories and news…"
              style={{
                width: '100%', padding: '13px 18px 13px 44px',
                background: 'var(--bg2)', border: '1px solid var(--border2)',
                borderRadius: 12, color: 'var(--text)',
                fontFamily: 'var(--sans)', fontSize: 14,
                outline: 'none', transition: 'border-color .2s, box-shadow .2s',
                boxShadow: '0 4px 20px rgba(0,0,0,.3)',
              }}
              onFocus={e => {
                e.target.style.borderColor = 'rgba(0,212,255,.45)'
                e.target.style.boxShadow = '0 0 0 3px rgba(0,212,255,.1),0 4px 20px rgba(0,0,0,.3)'
              }}
              onBlur={e => {
                e.target.style.borderColor = 'var(--border2)'
                e.target.style.boxShadow = '0 4px 20px rgba(0,0,0,.3)'
              }}
            />
            {loading && (
              <span style={{
                position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)',
                width: 16, height: 16, border: '2px solid var(--accent)', borderTopColor: 'transparent',
                borderRadius: '50%', animation: 'spin .7s linear infinite', display: 'inline-block',
              }} />
            )}
          </div>

          {/* Filter pills */}
          <div style={{ display: 'flex', gap: 6 }}>
            {[
              { key: 'all',   label: '⊕ All' },
              { key: 'repos', label: '📦 Repos' },
              { key: 'news',  label: '📰 News' },
            ].map(f => (
              <button
                key={f.key}
                onClick={() => switchFilter(f.key)}
                style={{
                  padding: '10px 18px', borderRadius: 10,
                  border: `1px solid ${filter === f.key ? 'rgba(0,212,255,.4)' : 'var(--border2)'}`,
                  background: filter === f.key ? 'rgba(0,212,255,.08)' : 'transparent',
                  color: filter === f.key ? 'var(--accent)' : 'var(--text2)',
                  fontFamily: 'var(--sans)', fontSize: 13,
                  cursor: 'pointer', transition: 'all .15s', whiteSpace: 'nowrap',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Result count */}
        {!loading && query && (
          <p style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--text3)', marginTop: 12 }}>
            {filter === 'all' && `${totalRepos.toLocaleString()} repos · ${news.length} news articles`}
            {filter === 'repos' && `${totalRepos.toLocaleString()} repositories found · showing ${repos.length}`}
            {filter === 'news' && `${news.length} news articles from trusted sources`}
          </p>
        )}
      </div>

      {/* ── Error ── */}
      {error && (
        <div style={{
          padding: '14px 18px', marginBottom: 24,
          background: 'rgba(239,68,68,.08)', border: '1px solid rgba(239,68,68,.25)',
          borderRadius: 10, color: 'var(--red)', fontSize: 13, fontFamily: 'var(--mono)',
        }}>
          ⚠ {error}
        </div>
      )}

      {/* ── Empty state ── */}
      {!loading && query && totalResults === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--text3)' }}>
          <div style={{ fontSize: 36, marginBottom: 16 }}>🔍</div>
          <p style={{ fontSize: 15 }}>No results found for "<strong style={{ color: 'var(--text2)' }}>{query}</strong>"</p>
          <p style={{ fontSize: 12, marginTop: 8, fontFamily: 'var(--mono)' }}>Try a different search term or filter</p>
        </div>
      )}

      {/* ── No query ── */}
      {!query && !loading && (
        <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--text3)' }}>
          <div style={{ fontSize: 36, marginBottom: 16 }}>🗂</div>
          <p style={{ fontSize: 15 }}>Enter a search term to browse the library</p>
        </div>
      )}

      {/* ── Loading skeletons ── */}
      {loading && (
        <div>
          {(filter === 'all' || filter === 'news') && (
            <div style={{ marginBottom: 40 }}>
              <SectionHeader icon="📰" title="News" />
              <div className="news-grid">
                {[...Array(8)].map((_, i) => <SkeletonCard key={i} type="news" />)}
              </div>
            </div>
          )}
          {(filter === 'all' || filter === 'repos') && (
            <div>
              <SectionHeader icon="📦" title="Repositories" />
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))',
                gap: 16,
              }}>
                {[...Array(6)].map((_, i) => <SkeletonCard key={i} type="repo" />)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Results ── */}
      {!loading && (
        <>
          {/* News section */}
          {filter !== 'repos' && news.length > 0 && (
            <div style={{ marginBottom: 48 }}>
              <SectionHeader icon="📰" title="News" count={news.length} />
              <div className="news-grid">
                {news.map((a, i) => <NewsCard key={i} article={a} />)}
              </div>
            </div>
          )}

          {/* Repos section */}
          {filter !== 'news' && repos.length > 0 && (
            <div>
              <SectionHeader icon="📦" title="Repositories" count={totalRepos} />
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))',
                gap: 16,
              }}>
                {repos.map((r, i) => (
                  <RepoCard key={`${r.id}-${i}`} repo={r} onClick={setSelected} />
                ))}
              </div>

              {repos.length < totalRepos && repos.length < 60 && (
                <div style={{ textAlign: 'center', marginTop: 32 }}>
                  <button
                    onClick={loadMore}
                    disabled={loading}
                    style={{
                      padding: '12px 36px', borderRadius: 10,
                      border: '1px solid var(--border2)',
                      background: 'transparent', color: 'var(--text)',
                      fontSize: 14, cursor: 'pointer', transition: 'all .18s',
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.borderColor = 'rgba(0,212,255,.3)'
                      e.currentTarget.style.color = 'var(--accent)'
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.borderColor = 'var(--border2)'
                      e.currentTarget.style.color = 'var(--text)'
                    }}
                  >
                    Load more repos
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {selected && <PreviewModal repo={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}

function SectionHeader({ icon, title, count }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      marginBottom: 16, paddingBottom: 12,
      borderBottom: '1px solid var(--border)',
    }}>
      <span style={{ fontSize: 18 }}>{icon}</span>
      <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{title}</span>
      {count != null && (
        <span style={{
          fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--text3)',
          padding: '2px 8px', borderRadius: 20,
          background: 'var(--bg3)', border: '1px solid var(--border)',
        }}>
          {count.toLocaleString()}
        </span>
      )}
    </div>
  )
}
