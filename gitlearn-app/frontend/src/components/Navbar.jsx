import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'

const styles = {
  nav: {
    position: 'sticky', top: 0, zIndex: 200,
    height: 56, background: 'rgba(8,10,15,.92)',
    backdropFilter: 'blur(18px)',
    borderBottom: '1px solid rgba(255,255,255,.055)',
    display: 'flex', alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 24px', gap: 16,
  },
  logo: {
    display: 'flex', alignItems: 'center', gap: 10,
    textDecoration: 'none',
  },
  logoMark: {
    width: 32, height: 32,
    background: 'linear-gradient(135deg,#00d4ff,#7c3aed)',
    borderRadius: 9, display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    fontSize: 14, fontFamily: 'var(--mono)',
    fontWeight: 700, color: '#fff', flexShrink: 0,
    boxShadow: '0 0 18px rgba(0,212,255,.3)',
  },
  logoText: {
    fontFamily: 'var(--mono)', fontSize: 15,
    fontWeight: 700, letterSpacing: '-.5px', color: 'var(--text)',
  },
  logoSpan: { color: 'var(--accent)' },
  right: { display: 'flex', alignItems: 'center', gap: 12 },
  pill: {
    display: 'flex', alignItems: 'center', gap: 6,
    fontSize: 11, fontFamily: 'var(--mono)',
    color: 'var(--accent3)',
    background: 'rgba(16,185,129,.07)',
    border: '1px solid rgba(16,185,129,.18)',
    borderRadius: 20, padding: '4px 12px',
  },
  dot: {
    width: 5, height: 5, borderRadius: '50%',
    background: 'var(--accent3)',
    animation: 'blink 2s infinite',
  },
  homeBtn: {
    padding: '6px 16px', borderRadius: 8,
    border: '1px solid rgba(255,255,255,.08)',
    background: 'transparent', color: 'var(--text2)',
    fontSize: 12, fontFamily: 'var(--mono)',
    cursor: 'pointer', transition: 'all .15s',
  },
  ghLink: {
    display: 'flex', alignItems: 'center', gap: 6,
    padding: '6px 14px', borderRadius: 8,
    border: '1px solid rgba(255,255,255,.08)',
    color: 'var(--text2)', fontSize: 12,
    fontFamily: 'var(--mono)', transition: 'all .15s',
    textDecoration: 'none',
  },
}

export default function Navbar() {
  const location = useLocation()
  const navigate = useNavigate()
  const isHome   = location.pathname === '/'
  const isRepos  = location.pathname.startsWith('/repos')
  const isNews   = location.pathname === '/news' || location.pathname.startsWith('/news/')

  // Extract repo name from path for breadcrumb
  const parts = location.pathname.split('/').filter(Boolean)
  const mode  = parts[0]   // learn | quiz | practice
  const owner = parts[1]
  const repo  = parts[2]
  const modes = { learn: '📚 Learn', quiz: '📝 Quiz', practice: '💻 Practice' }

  return (
    <nav style={styles.nav}>
      <Link to="/" style={styles.logo}>
        <div style={styles.logoMark}>GL</div>
        <span style={styles.logoText}>
          Git<span style={styles.logoSpan}>Learn</span>
        </span>
      </Link>

      {/* Breadcrumb on inner pages */}
      {!isHome && owner && repo && (
        <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:12, fontFamily:'var(--mono)', color:'var(--text3)' }}>
          <span style={{ cursor:'pointer', color:'var(--text2)' }} onClick={() => navigate('/')}>Home</span>
          <span>/</span>
          <span style={{ color:'var(--text2)' }}>{owner}/{repo}</span>
          <span>/</span>
          <span style={{ color:'var(--accent)' }}>{modes[mode] || mode}</span>
        </div>
      )}

      <div style={styles.right}>
        <button
          style={{
            ...styles.homeBtn,
            borderColor: isRepos ? 'rgba(0,212,255,.35)' : styles.homeBtn.border,
            color: isRepos ? 'var(--accent)' : styles.homeBtn.color,
            background: isRepos ? 'rgba(0,212,255,.08)' : 'transparent',
          }}
          onClick={() => navigate('/repos')}
        >
          📦 Repos
        </button>
        <button
          style={{
            ...styles.homeBtn,
            borderColor: isNews ? 'rgba(0,212,255,.35)' : styles.homeBtn.border,
            color: isNews ? 'var(--accent)' : styles.homeBtn.color,
            background: isNews ? 'rgba(0,212,255,.08)' : 'transparent',
          }}
          onClick={() => navigate('/news')}
        >
          📰 News
        </button>
        {!isHome && (
          <button
            style={styles.homeBtn}
            onClick={() => navigate('/')}
            onMouseOver={e => { e.target.style.borderColor='rgba(0,212,255,.3)'; e.target.style.color='var(--accent)'; }}
            onMouseOut={e  => { e.target.style.borderColor='rgba(255,255,255,.08)'; e.target.style.color='var(--text2)'; }}
          >
            ← Home
          </button>
        )}
        <a
          href="https://github.com"
          target="_blank"
          rel="noopener noreferrer"
          style={styles.ghLink}
          onMouseOver={e => e.currentTarget.style.borderColor='rgba(255,255,255,.18)'}
          onMouseOut={e  => e.currentTarget.style.borderColor='rgba(255,255,255,.08)'}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/>
          </svg>
          GitHub
        </a>
        <div style={styles.pill}>
          <div style={styles.dot} />
          AI Active
        </div>
      </div>
    </nav>
  )
}
