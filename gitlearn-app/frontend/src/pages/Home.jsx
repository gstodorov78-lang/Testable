import { useState, useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import RepoCard from '../components/RepoCard.jsx'
import PreviewModal from '../components/PreviewModal.jsx'
import { searchRepos, searchNews, suggestSearch } from '../services/api.js'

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
const FEATURED = ['fastapi', 'react', 'tensorflow', 'kubernetes', 'rust lang', 'next.js']
const PLACEHOLDER_IMG = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><rect fill="%230d1018" width="240" height="160"/><text x="120" y="86" font-size="36" text-anchor="middle" fill="%233d4460">📰</text></svg>'

/* ── Autocomplete Suggestion Row ─────────────── */
function SuggestionRow({ item, onSelect }) {
  const [hov, setHov] = useState(false)
  return (
    <div
      onMouseDown={() => onSelect(item)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display:'flex', alignItems:'center', gap:10,
        padding:'9px 14px', cursor:'pointer',
        background: hov ? 'rgba(0,212,255,.06)' : 'transparent',
        transition:'background .1s',
      }}
    >
      {item.type === 'repo' ? (
        <>
          <span style={{fontSize:13,flexShrink:0}}>⑂</span>
          <div style={{minWidth:0,flex:1}}>
            <div style={{fontSize:13,color:'var(--text)',fontWeight:600}} className="truncate">{item.label}</div>
            {item.sublabel && <div style={{fontSize:11,color:'var(--text3)'}} className="truncate">{item.sublabel}</div>}
          </div>
          <div style={{fontSize:10,fontFamily:'var(--mono)',color:'var(--text3)',flexShrink:0}}>
            ★ {item.stars >= 1000 ? (item.stars/1000).toFixed(1)+'k' : item.stars}
          </div>
        </>
      ) : (
        <>
          {item.image
            ? <img src={item.image} alt="" style={{width:36,height:26,objectFit:'cover',borderRadius:4,flexShrink:0}} onError={e=>{e.currentTarget.style.display='none'}} />
            : <span style={{fontSize:13,flexShrink:0}}>📰</span>
          }
          <div style={{minWidth:0,flex:1}}>
            <div style={{fontSize:12,color:'var(--text)',lineHeight:1.35}} className="truncate">{item.label}</div>
            <div style={{fontSize:10,fontFamily:'var(--mono)',color:'var(--accent)',marginTop:2}}>{item.source}</div>
          </div>
          <span style={{fontSize:10,color:'var(--text3)',flexShrink:0}}>↗</span>
        </>
      )}
    </div>
  )
}

/* ── Autocomplete Dropdown ───────────────────── */
function SuggestionDropdown({ suggestions, onSelect, visible }) {
  if (!visible || !suggestions.length) return null
  const repos = suggestions.filter(s=>s.type==='repo')
  const news  = suggestions.filter(s=>s.type==='news')
  return (
    <div style={{
      position:'absolute',top:'calc(100% + 4px)',left:0,right:0,
      background:'var(--bg2)',border:'1px solid rgba(0,212,255,.2)',
      borderRadius:12,overflow:'hidden',zIndex:999,
      boxShadow:'0 16px 48px rgba(0,0,0,.6)',
    }}>
      {repos.length > 0 && <>
        <div style={{fontSize:9,fontFamily:'var(--mono)',letterSpacing:'1.5px',textTransform:'uppercase',color:'var(--text3)',padding:'8px 14px 4px',background:'rgba(0,0,0,.2)'}}>📦 Repositories</div>
        {repos.map((s,i)=><SuggestionRow key={'r'+i} item={s} onSelect={onSelect}/>)}
      </>}
      {news.length > 0 && <>
        <div style={{fontSize:9,fontFamily:'var(--mono)',letterSpacing:'1.5px',textTransform:'uppercase',color:'var(--text3)',padding:'8px 14px 4px',background:'rgba(0,0,0,.2)',borderTop:'1px solid var(--border)'}}>📰 News</div>
        {news.map((s,i)=><SuggestionRow key={'n'+i} item={s} onSelect={onSelect}/>)}
      </>}
    </div>
  )
}

/* ── News Card (grid style: image top, title bottom) ─── */
function NewsCard({ article }) {
  const navigate = useNavigate()
  const PLACEHOLDER_ICON = '📰'
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => { setImgFailed(false) }, [article?.url])

  const handleClick = () => {
    const id = btoa(encodeURIComponent(article.url)).replace(/=/g, '')
    try { localStorage.setItem(`news_${id}`, JSON.stringify(article)) } catch {}
    navigate(`/news/${id}`)
  }

  return (
    <div
      onClick={handleClick}
      style={{
        background:'var(--card)',border:'1px solid var(--border)',borderRadius:14,
        overflow:'hidden',cursor:'pointer',transition:'all .22s ease',
        display:'grid',gridTemplateRows:'3fr 2fr',aspectRatio:'4 / 5',minHeight:0,
      }}
      onMouseEnter={e=>{e.currentTarget.style.borderColor='rgba(0,212,255,.25)';e.currentTarget.style.transform='translateY(-3px)';e.currentTarget.style.boxShadow='0 12px 36px rgba(0,0,0,.45)'}}
      onMouseLeave={e=>{e.currentTarget.style.borderColor='var(--border)';e.currentTarget.style.transform='translateY(0)';e.currentTarget.style.boxShadow='none'}}
    >
      {/* Image — 3 parts out of total 5 */}
      <div style={{position:'relative',width:'100%',height:'100%',overflow:'hidden'}}>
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
            style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'cover',display:'block'}}
          />
        )}
        <div style={{position:'absolute',top:8,left:8,background:'rgba(0,0,0,.65)',backdropFilter:'blur(6px)',borderRadius:6,padding:'3px 8px',fontSize:9,fontFamily:'var(--mono)',color:'var(--accent)',letterSpacing:'1px',textTransform:'uppercase'}}>
          {article.source}
        </div>
      </div>
      {/* Title */}
      <div style={{padding:'10px 12px 12px',height:'100%',display:'flex',flexDirection:'column',justifyContent:'space-between'}}>
        <div style={{fontSize:12,fontWeight:700,color:'var(--text)',lineHeight:1.4,overflow:'hidden',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical'}}>
          {article.title}
        </div>
        <div style={{marginTop:8,fontSize:9,color:'var(--text3)',fontFamily:'var(--mono)',display:'flex',alignItems:'center',gap:6}}>
          <span style={{width:4,height:4,borderRadius:'50%',background:'var(--accent)',display:'inline-block',opacity:.6}}/>
          Read article →
        </div>
      </div>
    </div>
  )
}

function SectionHeader({ icon, title, count, shown }) {
  return (
    <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:16,paddingBottom:12,borderBottom:'1px solid var(--border)'}}>
      <span style={{fontSize:16}}>{icon}</span>
      <span style={{fontSize:14,fontWeight:700,color:'var(--text)'}}>{title}</span>
      {count!=null && (
        <span style={{fontSize:10,fontFamily:'var(--mono)',color:'var(--text3)',padding:'2px 8px',borderRadius:20,background:'var(--bg3)',border:'1px solid var(--border)'}}>
          {shown!=null ? `${shown} of ${count.toLocaleString()}` : count.toLocaleString()}
        </span>
      )}
    </div>
  )
}

/* ── Main ────────────────────────────────────── */
export default function Home() {
  const navigate = useNavigate()
  const [query,       setQuery]       = useState('')
  const [lang,        setLang]        = useState('')
  const [filter,      setFilter]      = useState('all')
  const [repos,       setRepos]       = useState([])
  const [news,        setNews]        = useState([])
  const [suggestions, setSuggestions] = useState([])
  const [showDrop,    setShowDrop]    = useState(false)
  const [loading,     setLoading]     = useState(false)
  const [error,       setError]       = useState(null)
  const [page,        setPage]        = useState(1)
  const [totalCount,  setTotalCount]  = useState(0)
  const [selected,    setSelected]    = useState(null)
  const [hasSearched, setHasSearched] = useState(false)
  const inputRef   = useRef(null)
  const debRef     = useRef(null)
  const sugRef     = useRef(null)
  const wrapRef    = useRef(null)

  useEffect(() => {
    const h = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setShowDrop(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const fetchSuggestions = useCallback(async (q) => {
    if (!q.trim() || q.length < 2) { setSuggestions([]); return }
    try {
      const data = await suggestSearch(q)
      setSuggestions(data.suggestions || [])
      setShowDrop(true)
    } catch { setSuggestions([]) }
  }, [])

  const doSearch = useCallback(async (q, l, f, p=1) => {
    if (!q.trim()) { setRepos([]); setNews([]); setHasSearched(false); return }
    setLoading(true); setError(null); setHasSearched(true)
    try {
      const repoP = f !== 'news'  ? searchRepos(q, l, p) : Promise.resolve({items:[],total_count:0})
      const newsP = f !== 'repos' ? searchNews(q)         : Promise.resolve({items:[]})
      const [rData, nData] = await Promise.all([repoP, newsP])
      setRepos(p===1 ? rData.items : prev => [...prev, ...rData.items])
      setTotalCount(rData.total_count||0)
      setNews(nData.items||[])
    } catch (err) {
      setError(err.response?.data?.detail || 'Search failed. Check backend is running.')
    } finally { setLoading(false) }
  }, [])

  const handleInput = (e) => {
    const v = e.target.value; setQuery(v); setPage(1)
    clearTimeout(debRef.current); clearTimeout(sugRef.current)
    sugRef.current  = setTimeout(() => fetchSuggestions(v), 260)
    debRef.current  = setTimeout(() => doSearch(v, lang, filter, 1), 500)
  }

  const handleKeyDown = (e) => {
    if (e.key==='Escape') { setShowDrop(false); return }
    if (e.key==='Enter') {
      setShowDrop(false)
      clearTimeout(debRef.current); clearTimeout(sugRef.current)
      navigate(`/library?q=${encodeURIComponent(query)}&filter=${filter}`)
    }
  }

  const handleSuggestionSelect = (item) => {
    setShowDrop(false)
    if (item.type==='repo') { setQuery(item.repo); doSearch(item.repo, lang, filter, 1) }
    else {
      const id = btoa(encodeURIComponent(item.url)).replace(/=/g, '')
      try { localStorage.setItem(`news_${id}`, JSON.stringify({ title: item.label, url: item.url, source: item.source, image: item.image, summary: '' })) } catch {}
      navigate(`/news/${id}`)
    }
  }

  const handleLang    = (l) => { setLang(l); setPage(1); doSearch(query,l,filter,1) }
  const switchFilter  = (f) => { setFilter(f); setPage(1); if(query) doSearch(query,lang,f,1) }
  const handleFeatured= (q) => { setQuery(q); setPage(1); doSearch(q,lang,filter,1) }
  const handleLoadMore= () => { const n=page+1; setPage(n); doSearch(query,lang,filter,n) }

  useEffect(() => { inputRef.current?.focus() }, [])

  return (
    <div style={{position:'relative',zIndex:1}}>

      {/* Hero */}
      <div style={{textAlign:'center',padding:'64px 24px 32px',maxWidth:720,margin:'0 auto'}}>
        <div style={{fontSize:11,fontFamily:'var(--mono)',letterSpacing:'2px',textTransform:'uppercase',color:'var(--accent)',marginBottom:16,display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
          <span style={{width:24,height:1,background:'var(--accent)',display:'inline-block',opacity:.4}}/>
          AI-Powered Learning Platform
          <span style={{width:24,height:1,background:'var(--accent)',display:'inline-block',opacity:.4}}/>
        </div>
        <h1 style={{fontSize:48,fontWeight:800,lineHeight:1.1,letterSpacing:'-.8px',marginBottom:16,background:'linear-gradient(135deg,#fff 30%,rgba(255,255,255,.55))',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent'}}>
          Learn from<br/>real GitHub code
        </h1>
        <p style={{fontSize:16,color:'var(--text2)',lineHeight:1.75,marginBottom:28}}>
          Search any repository. Preview the code. Let AI generate a full course, quiz, and practice exercises — from the actual source.
        </p>

        {/* Filter pills */}
        <div style={{display:'flex',gap:6,justifyContent:'center',marginBottom:16}}>
          {[{key:'all',label:'⊕ All'},{key:'repos',label:'📦 Repos'},{key:'news',label:'📰 News'}].map(f=>(
            <button key={f.key} onClick={()=>switchFilter(f.key)} style={{padding:'7px 18px',borderRadius:20,border:`1px solid ${filter===f.key?'rgba(0,212,255,.4)':'var(--border)'}`,background:filter===f.key?'rgba(0,212,255,.08)':'transparent',color:filter===f.key?'var(--accent)':'var(--text2)',fontFamily:'var(--mono)',fontSize:11,cursor:'pointer',transition:'all .15s'}}>
              {f.label}
            </button>
          ))}
        </div>

        {/* Search box */}
        <div ref={wrapRef} style={{position:'relative',maxWidth:540,margin:'0 auto'}}>
          <span style={{position:'absolute',left:18,top:'50%',transform:'translateY(-50%)',fontSize:16,pointerEvents:'none'}}>🔍</span>
          <input
            ref={inputRef}
            value={query}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            onFocus={e=>{e.target.style.borderColor='rgba(0,212,255,.45)';e.target.style.boxShadow='0 0 0 3px rgba(0,212,255,.12),0 8px 32px rgba(0,0,0,.3)';if(suggestions.length)setShowDrop(true)}}
            onBlur={e=>{e.target.style.borderColor='var(--border2)';e.target.style.boxShadow='0 8px 32px rgba(0,0,0,.3)'}}
            placeholder="Search repos & news… press Enter for full results"
            style={{width:'100%',padding:'16px 20px 16px 50px',background:'var(--bg2)',border:'1px solid var(--border2)',borderRadius:14,color:'var(--text)',fontFamily:'var(--sans)',fontSize:15,outline:'none',transition:'border-color .2s,box-shadow .2s',boxShadow:'0 8px 32px rgba(0,0,0,.3)'}}
          />
          {loading && <span style={{position:'absolute',right:16,top:'50%',transform:'translateY(-50%)',width:18,height:18,border:'2px solid var(--accent)',borderTopColor:'transparent',borderRadius:'50%',animation:'spin .7s linear infinite',display:'inline-block'}}/>}
          <SuggestionDropdown suggestions={suggestions} onSelect={handleSuggestionSelect} visible={showDrop}/>
        </div>

        {query && (
          <p style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--text3)',marginTop:8}}>
            Press <kbd style={{background:'var(--bg3)',border:'1px solid var(--border2)',borderRadius:4,padding:'1px 6px',fontSize:10}}>Enter</kbd> to open full Library results
          </p>
        )}

        {/* Language filters */}
        <div style={{display:'flex',gap:8,flexWrap:'wrap',justifyContent:'center',marginTop:16}}>
          {LANG_OPTIONS.map(opt=>(
            <button key={opt.value} onClick={()=>handleLang(opt.value)}
              style={{padding:'6px 16px',borderRadius:20,border:`1px solid ${lang===opt.value?'rgba(0,212,255,.4)':'var(--border)'}`,background:lang===opt.value?'rgba(0,212,255,.08)':'transparent',color:lang===opt.value?'var(--accent)':'var(--text2)',fontFamily:'var(--mono)',fontSize:11,cursor:'pointer',transition:'all .15s',display:'flex',alignItems:'center',gap:5}}
            >
              {opt.color && <span style={{width:7,height:7,borderRadius:'50%',background:opt.color,display:'inline-block'}}/>}
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Featured */}
      {!hasSearched && (
        <div style={{padding:'0 24px 48px',maxWidth:960,margin:'0 auto'}}>
          <p style={{textAlign:'center',fontSize:11,fontFamily:'var(--mono)',color:'var(--text3)',letterSpacing:'1px',textTransform:'uppercase',marginBottom:16}}>Try a featured search</p>
          <div style={{display:'flex',gap:10,flexWrap:'wrap',justifyContent:'center'}}>
            {FEATURED.map(f=>(
              <button key={f} onClick={()=>handleFeatured(f)}
                style={{padding:'8px 20px',borderRadius:24,border:'1px solid var(--border)',background:'var(--card)',color:'var(--text2)',fontFamily:'var(--sans)',fontSize:13,cursor:'pointer',transition:'all .18s'}}
                onMouseEnter={e=>{e.currentTarget.style.borderColor='rgba(0,212,255,.3)';e.currentTarget.style.color='var(--accent)';e.currentTarget.style.background='rgba(0,212,255,.05)'}}
                onMouseLeave={e=>{e.currentTarget.style.borderColor='var(--border)';e.currentTarget.style.color='var(--text2)';e.currentTarget.style.background='var(--card)'}}
              >{f}</button>
            ))}
          </div>
          <div style={{display:'flex',gap:32,justifyContent:'center',marginTop:56,flexWrap:'wrap'}}>
            {[{icon:'🔍',label:'Real repositories from GitHub'},{icon:'✦',label:'AI-generated structured courses'},{icon:'📝',label:'Context-aware quizzes'},{icon:'💻',label:'Hands-on coding exercises'}].map(s=>(
              <div key={s.label} style={{display:'flex',alignItems:'center',gap:10,fontSize:13,color:'var(--text3)'}}><span>{s.icon}</span><span>{s.label}</span></div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div style={{maxWidth:600,margin:'0 auto 24px',padding:'16px 20px',background:'rgba(239,68,68,.08)',border:'1px solid rgba(239,68,68,.25)',borderRadius:10,color:'var(--red)',fontSize:13,fontFamily:'var(--mono)',textAlign:'center'}}>
          ⚠ {error}
        </div>
      )}

      {/* Results */}
      {hasSearched && (
        <div style={{padding:'0 24px 48px',maxWidth:1400,margin:'0 auto'}}>
          {filter!=='repos' && news.length>0 && (
            <div style={{marginBottom:40}}>
              <SectionHeader icon="📰" title="News" count={news.length}/>
              <div className="news-grid">
                {news.map((a,i)=><NewsCard key={i} article={a}/>)}
              </div>
            </div>
          )}
          {filter!=='news' && repos.length>0 && (
            <div>
              <SectionHeader icon="📦" title="Repositories" count={totalCount} shown={repos.length}/>
              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(300px,1fr))',gap:16}}>
                {repos.map((r,i)=><RepoCard key={`${r.id}-${i}`} repo={r} onClick={setSelected}/>)}
              </div>
              {repos.length<totalCount && repos.length<60 && (
                <div style={{textAlign:'center',marginTop:36}}>
                  <button onClick={handleLoadMore} disabled={loading}
                    style={{padding:'12px 36px',borderRadius:10,border:'1px solid var(--border2)',background:'transparent',color:loading?'var(--text3)':'var(--text)',fontFamily:'var(--sans)',fontSize:14,cursor:loading?'default':'pointer',transition:'all .18s'}}
                    onMouseEnter={e=>{if(!loading){e.currentTarget.style.borderColor='rgba(0,212,255,.3)';e.currentTarget.style.color='var(--accent)'}}}
                    onMouseLeave={e=>{e.currentTarget.style.borderColor='var(--border2)';e.currentTarget.style.color='var(--text)'}}
                  >{loading?'Loading…':'Load more'}</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {loading && !hasSearched && (
        <div style={{padding:'0 24px',maxWidth:1400,margin:'0 auto',display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(300px,1fr))',gap:16}}>
          {[...Array(9)].map((_,i)=>(
            <div key={i} style={{background:'var(--card)',border:'1px solid var(--border)',borderRadius:14,padding:20,height:200}}>
              <div className="skeleton" style={{height:16,width:'60%',marginBottom:10}}/>
              <div className="skeleton" style={{height:12,width:'90%',marginBottom:8}}/>
              <div className="skeleton" style={{height:12,width:'75%',marginBottom:24}}/>
              <div className="skeleton" style={{height:8,width:'40%'}}/>
            </div>
          ))}
        </div>
      )}

      {selected && <PreviewModal repo={selected} onClose={()=>setSelected(null)}/>}
    </div>
  )
}
