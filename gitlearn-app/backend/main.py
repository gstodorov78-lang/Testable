"""
GitLearn AI Backend — FastAPI
Serves GitHub data and AI-generated learning content via Anthropic Claude.
"""
import os, base64, json, asyncio
from typing import Optional
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import httpx
from pydantic import BaseModel
import anthropic

app = FastAPI(title="GitLearn API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Config ────────────────────────────────────────────────
GITHUB_TOKEN  = os.getenv("GITHUB_TOKEN", "")
ANTHROPIC_KEY = os.getenv("ANTHROPIC_API_KEY", "")
GH_HEADERS    = {"Authorization": f"token {GITHUB_TOKEN}", "Accept": "application/vnd.github.v3+json"} if GITHUB_TOKEN else {"Accept": "application/vnd.github.v3+json"}

_ai_cache: dict = {}          # simple in-process cache

# In-memory caches to keep /api/news fast.
_news_cache: dict = {}       # query -> {ts, payload}
_news_image_cache: dict = {} # url -> {ts, image}

NEWS_CACHE_TTL_SECONDS = 600          # 10 minutes
NEWS_IMAGE_CACHE_TTL_SECONDS = 86400 # 24 hours


# ─── Models ────────────────────────────────────────────────
class GenerateRequest(BaseModel):
    owner:       str
    repo:        str
    readme:      str
    description: Optional[str] = ""
    language:    Optional[str] = ""
    topics:      Optional[list] = []


# ─── GitHub helpers ────────────────────────────────────────
async def gh_get(url: str) -> dict | list:
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(url, headers=GH_HEADERS)
        if resp.status_code == 403:
            raise HTTPException(429, "GitHub rate-limit exceeded. Set GITHUB_TOKEN env var.")
        if resp.status_code == 404:
            raise HTTPException(404, f"GitHub resource not found: {url}")
        resp.raise_for_status()
        return resp.json()


# ─── GitHub Endpoints ──────────────────────────────────────
@app.get("/api/search")
async def search_repos(
    q:        str = Query(..., min_length=1),
    lang:     str = Query("", alias="lang"),
    page:     int = Query(1, ge=1),
    per_page: int = Query(12, ge=1, le=30),
):
    query = q
    if lang:
        query += f" language:{lang}"
    query += " stars:>50 is:public"
    url = (
        f"https://api.github.com/search/repositories"
        f"?q={query}&sort=stars&order=desc&page={page}&per_page={per_page}"
    )
    data = await gh_get(url)
    items = data.get("items", [])
    return {
        "total_count": data.get("total_count", 0),
        "items": [
            {
                "id":          r["id"],
                "full_name":   r["full_name"],
                "owner":       r["owner"]["login"],
                "repo":        r["name"],
                "description": r.get("description") or "",
                "stars":       r["stargazers_count"],
                "forks":       r["forks_count"],
                "language":    r.get("language") or "Unknown",
                "topics":      r.get("topics", []),
                "html_url":    r["html_url"],
                "pushed_at":   r.get("pushed_at", ""),
            }
            for r in items
        ],
    }


@app.get("/api/repo/{owner}/{repo}/readme")
async def get_readme(owner: str, repo: str):
    try:
        data = await gh_get(f"https://api.github.com/repos/{owner}/{repo}/readme")
        content = base64.b64decode(data["content"]).decode("utf-8", errors="replace")
        return {"content": content, "path": data.get("path", "README.md")}
    except HTTPException:
        return {"content": "", "path": "README.md"}


@app.get("/api/repo/{owner}/{repo}/tree")
async def get_file_tree(owner: str, repo: str):
    """Return recursive file tree (top 200 files, filtered to useful extensions)."""
    SHOW_EXTS = {
        ".py", ".js", ".ts", ".jsx", ".tsx", ".go", ".rs", ".java",
        ".cpp", ".c", ".h", ".cs", ".rb", ".php", ".swift", ".kt",
        ".md", ".json", ".yaml", ".yml", ".toml", ".env.example",
        ".sh", ".dockerfile", "dockerfile", ".html", ".css", ".scss",
        ".vue", ".svelte", ".sql", ".graphql",
    }
    try:
        data = await gh_get(
            f"https://api.github.com/repos/{owner}/{repo}/git/trees/HEAD?recursive=1"
        )
        tree = data.get("tree", [])
        filtered = [
            {"path": item["path"], "type": item["type"], "size": item.get("size", 0)}
            for item in tree
            if item["type"] == "tree" or any(
                item["path"].lower().endswith(ext) for ext in SHOW_EXTS
            )
        ][:200]
        return {"tree": filtered, "truncated": data.get("truncated", False)}
    except HTTPException:
        return {"tree": [], "truncated": False}


@app.get("/api/repo/{owner}/{repo}/file")
async def get_file_content(owner: str, repo: str, path: str = Query(...)):
    MAX_BYTES = 200_000   # 200 KB cap
    try:
        data = await gh_get(
            f"https://api.github.com/repos/{owner}/{repo}/contents/{path}"
        )
        if isinstance(data, list):
            raise HTTPException(400, "Path is a directory, not a file")
        size = data.get("size", 0)
        if size > MAX_BYTES:
            return {
                "content": f"// File too large ({size/1024:.0f} KB). Open on GitHub.\n// {data.get('html_url', '')}",
                "language": _ext_to_lang(path),
                "truncated": True,
            }
        raw = data.get("content", "")
        content = base64.b64decode(raw).decode("utf-8", errors="replace")
        return {"content": content, "language": _ext_to_lang(path), "truncated": False}
    except HTTPException as e:
        if e.status_code == 404:
            return {"content": "// File not found", "language": "plaintext", "truncated": False}
        raise


def _ext_to_lang(path: str) -> str:
    ext = "." + path.rsplit(".", 1)[-1].lower() if "." in path else ""
    MAP = {
        ".py": "python", ".js": "javascript", ".ts": "typescript",
        ".jsx": "jsx", ".tsx": "tsx", ".go": "go", ".rs": "rust",
        ".java": "java", ".cpp": "cpp", ".c": "c", ".h": "cpp",
        ".cs": "csharp", ".rb": "ruby", ".php": "php", ".swift": "swift",
        ".kt": "kotlin", ".md": "markdown", ".json": "json",
        ".yaml": "yaml", ".yml": "yaml", ".toml": "toml",
        ".sh": "bash", ".html": "html", ".css": "css", ".scss": "scss",
        ".sql": "sql", ".graphql": "graphql", ".vue": "html",
    }
    return MAP.get(ext, "plaintext")


# ─── AI Generation Endpoints ───────────────────────────────
def _make_client() -> anthropic.Anthropic:
    if not ANTHROPIC_KEY:
        raise HTTPException(
            500,
            "ANTHROPIC_API_KEY not set. Add it to your .env file."
        )
    return anthropic.Anthropic(api_key=ANTHROPIC_KEY)


def _cache_key(kind: str, owner: str, repo: str) -> str:
    return f"{kind}:{owner}/{repo}"


@app.post("/api/generate/learn")
async def generate_learn(req: GenerateRequest):
    key = _cache_key("learn", req.owner, req.repo)
    if key in _ai_cache:
        return _ai_cache[key]

    client = _make_client()
    readme_snippet = req.readme[:6000] if req.readme else "No README available."

    prompt = f"""You are a senior software engineering educator creating a FreeCodeCamp-style course.

Repository: {req.owner}/{req.repo}
Language: {req.language}
Description: {req.description}
Topics: {", ".join(req.topics) if req.topics else "N/A"}

README (first 6000 chars):
---
{readme_snippet}
---

Generate a comprehensive, in-depth learning module as a JSON object.
Use REAL details from the README/repo — no generic placeholders.
Minimum 5 sections; expand to 7 if content warrants it.
Each section must have substantial content (3-6 paragraphs per section).

Return ONLY valid JSON in this exact shape (no markdown fences):
{{
  "title": "Course title based on the actual repo",
  "subtitle": "One-line tagline",
  "estimated_time": "e.g. 45 min",
  "difficulty": "Beginner | Intermediate | Advanced",
  "sections": [
    {{
      "id": 1,
      "title": "Section title",
      "icon": "emoji",
      "content": [
        {{
          "type": "paragraph",
          "text": "Detailed explanation paragraph (3-5 sentences minimum)"
        }},
        {{
          "type": "code",
          "language": "python",
          "caption": "What this code demonstrates",
          "code": "actual code example from or inspired by the repo"
        }},
        {{
          "type": "list",
          "heading": "Key points",
          "items": ["item 1", "item 2", "item 3"]
        }},
        {{
          "type": "callout",
          "variant": "info | warning | tip",
          "text": "Important note or tip"
        }}
      ]
    }}
  ],
  "key_takeaways": ["takeaway 1", "takeaway 2", "takeaway 3"]
}}

Section structure (MUST follow this order):
1. Introduction — What is this? Why does it exist? Core problem it solves.
2. Core Concepts — Fundamental ideas, architecture, data structures used.
3. Code Breakdown — Walk through the main code. Explain each piece.
4. Advanced Concepts — Deeper topics, edge cases, performance considerations.
5. Real-world Applications — How teams actually use this in production.
(Optional 6+: Configuration / Best Practices / Testing)
"""

    message = client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=4096,
        messages=[{"role": "user", "content": prompt}],
    )
    raw = message.content[0].text.strip()
    # Strip possible markdown fences
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1].rsplit("```", 1)[0]
    result = json.loads(raw)
    _ai_cache[key] = result
    return result


@app.post("/api/generate/quiz")
async def generate_quiz(req: GenerateRequest):
    key = _cache_key("quiz", req.owner, req.repo)
    if key in _ai_cache:
        return _ai_cache[key]

    client = _make_client()
    readme_snippet = req.readme[:4000] if req.readme else "No README available."

    prompt = f"""You are a senior educator creating a technical quiz.

Repository: {req.owner}/{req.repo}
Language: {req.language}
Description: {req.description}

README snippet:
---
{readme_snippet}
---

Generate 8 high-quality multiple-choice quiz questions based on this specific repository.
Questions must test REAL knowledge from the repo — installation, APIs, concepts, patterns.
Mix difficulty: 3 easy, 3 medium, 2 hard.

Return ONLY valid JSON (no markdown fences):
{{
  "title": "Quiz: {req.repo}",
  "questions": [
    {{
      "id": 1,
      "difficulty": "easy | medium | hard",
      "question": "Specific question about the repo",
      "options": ["A) ...", "B) ...", "C) ...", "D) ..."],
      "correct": 0,
      "explanation": "Detailed explanation of why this is correct, referencing the repo specifics"
    }}
  ]
}}
"""

    message = client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=2048,
        messages=[{"role": "user", "content": prompt}],
    )
    raw = message.content[0].text.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1].rsplit("```", 1)[0]
    result = json.loads(raw)
    _ai_cache[key] = result
    return result


@app.post("/api/generate/practice")
async def generate_practice(req: GenerateRequest):
    key = _cache_key("practice", req.owner, req.repo)
    if key in _ai_cache:
        return _ai_cache[key]

    client = _make_client()
    readme_snippet = req.readme[:4000] if req.readme else "No README available."

    prompt = f"""You are a senior software engineering mentor creating coding exercises.

Repository: {req.owner}/{req.repo}
Language: {req.language}
Description: {req.description}

README snippet:
---
{readme_snippet}
---

Generate 7 hands-on practice exercises for this specific repository.
Exercises must be actionable tasks using this library/project.
Order: 3 easy, 3 medium, 1 hard challenge.

Return ONLY valid JSON (no markdown fences):
{{
  "title": "Practice: {req.repo}",
  "exercises": [
    {{
      "id": 1,
      "title": "Short exercise title",
      "difficulty": "easy | medium | hard",
      "estimated_time": "e.g. 10 min",
      "description": "Clear problem description (2-3 sentences)",
      "task": "Exact coding task the learner should complete",
      "expected_output": "What the code should produce/do",
      "hints": ["hint 1", "hint 2"],
      "solution": "Complete working solution code",
      "explanation": "Why this solution works, what it teaches"
    }}
  ]
}}
"""

    message = client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=2048,
        messages=[{"role": "user", "content": prompt}],
    )
    raw = message.content[0].text.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1].rsplit("```", 1)[0]
    result = json.loads(raw)
    _ai_cache[key] = result
    return result


@app.get("/api/health")
async def health():
    return {"status": "ok", "cache_size": len(_ai_cache)}


# ─── News Fetch (RSS/trusted sources) ─────────────────────
import xml.etree.ElementTree as ET
from urllib.parse import quote as urlquote
import re as _re
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

TRUSTED_RSS_FEEDS = [
    # Keep this list small for speed + consistent imagery.
    ("Reuters Technology", "https://feeds.reuters.com/reuters/technology", "Reuters"),
    ("TechCrunch",         "https://techcrunch.com/feed/",                 "TechCrunch"),
    ("The Verge",          "https://www.theverge.com/rss/index.xml",       "The Verge"),
    ("GitHub Blog",        "https://github.blog/feed/",                    "GitHub Blog"),
]

SOURCE_PRIORITY = {
    "Reuters": 1,
    "TechCrunch": 2,
    "The Verge": 3,
    "GitHub Blog": 4,
}

def _strip_html(text: str) -> str:
    return _re.sub(r'<[^>]+>', '', text or '').strip()

def _extract_first_img_src(text: str) -> str:
    if not text:
        return ""
    m = _re.search(r'<img[^>]+src=["\']([^"\']+)["\']', text, flags=_re.IGNORECASE)
    src = (m.group(1).strip() if m else "")
    if src.startswith("//"):
        src = "https:" + src
    return src

def _query_terms(query: str) -> list[str]:
    return [t for t in _re.split(r"\s+", (query or "").strip().lower()) if len(t) >= 2]

def _is_relevant_article(parsed: dict, query: str) -> bool:
    terms = _query_terms(query)
    if not terms:
        return True
    haystack = f"{parsed.get('title', '')} {parsed.get('summary', '')}".lower()
    # Match if any meaningful term appears; exact full-phrase matching is too strict.
    return any(term in haystack for term in terms)

def _parse_pubdate_ts(pub: str) -> float:
    if not pub:
        return 0.0
    try:
        dt = parsedate_to_datetime(pub)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.timestamp()
    except Exception:
        pass
    # Atom feeds often use ISO timestamps
    try:
        s = pub.strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.timestamp()
    except Exception:
        return 0.0

def _build_fallback_image_url(title: str, query: str, source_name: str) -> str:
    """
    Fallback image URL when we can't extract an article image.
    Keep it stable (not random cats/stock redirects), and tech-themed.
    """
    return "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=640&q=70"

def _extract_meta_image(html: str) -> str:
    """
    Extract the most likely social preview image from an article HTML page.
    """
    if not html:
        return ""
    patterns = [
        r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']',
        r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']',
        r'<meta[^>]+name=["\']twitter:image["\'][^>]+content=["\']([^"\']+)["\']',
        r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+name=["\']twitter:image["\']',
    ]
    for pat in patterns:
        m = _re.search(pat, html, flags=_re.IGNORECASE)
        if m:
            src = m.group(1).strip()
            if src.startswith("//"):
                src = "https:" + src
            return src
    return ""

async def _resolve_article_image(article: dict, query: str) -> dict:
    """
    If RSS didn't provide an image, resolve it from the article HTML (og:image/twitter:image).
    Uses in-memory caching to avoid repeated HTTP fetches.
    """
    if article.get("image"):
        return article

    url = article.get("url", "")
    if not url.startswith("http"):
        article["image"] = _build_fallback_image_url(article.get("title", ""), query, article.get("source", ""))
        return article

    img_key = f"news_img:{url}"
    cached = _news_image_cache.get(img_key)
    if cached:
        age = datetime.now(timezone.utc).timestamp() - cached.get("ts", 0)
        if age < NEWS_IMAGE_CACHE_TTL_SECONDS and cached.get("image"):
            article["image"] = cached["image"]
            return article

    try:
        async with httpx.AsyncClient(timeout=3.0, follow_redirects=True,
                                     headers={"User-Agent": "GitLearn/2.0 image resolver"}) as c:
            r = await c.get(url)
            r.raise_for_status()
        resolved = _extract_meta_image(r.text)
        if not resolved:
            resolved = _build_fallback_image_url(article.get("title", ""), query, article.get("source", ""))
        article["image"] = resolved
        _news_image_cache[img_key] = {
            "ts": datetime.now(timezone.utc).timestamp(),
            "image": resolved,
        }
        return article
    except Exception:
        article["image"] = _build_fallback_image_url(article.get("title", ""), query, article.get("source", ""))
        _news_image_cache[img_key] = {
            "ts": datetime.now(timezone.utc).timestamp(),
            "image": article.get("image", ""),
        }
        return article

def _parse_rss_item(item, source_name: str) -> dict | None:
    def _t(tag):
        el = item.find(tag)
        if el is None:
            # try with namespaces
            for child in item:
                if child.tag.endswith('}' + tag) or child.tag == tag:
                    return child.text or ''
            return ''
        return el.text or ''

    title = _strip_html(_t('title'))
    link  = _t('link') or _t('{http://www.w3.org/2005/Atom}link')
    if not link:
        for child in item:
            if child.tag.endswith('}link') or child.tag == 'link':
                link = child.get('href', '') or child.text or ''
                if link:
                    break
    raw_desc = _t('description') or _t('{http://www.w3.org/2005/Atom}summary')
    desc  = _strip_html(raw_desc)
    pub   = _t('pubDate') or _t('published') or _t('{http://www.w3.org/2005/Atom}published')

    # image: try media tags/enclosures + embedded HTML images.
    img = ""
    encoded_html = ""
    for child in item.findall(".//*"):
        ltag = str(child.tag).lower()

        # Capture Atom/RSS media images
        if (("thumbnail" in ltag) or ("media:thumbnail" in ltag)) and (not img):
            img = child.get("url", "") or child.get("src", "") or child.text or ""
        if (("content" in ltag) or ("media:content" in ltag)) and (not img):
            img = child.get("url", "") or child.get("src", "") or child.text or ""

        # Capture enclosures
        if "enclosure" in ltag and child.get("type", "").lower().startswith("image") and (not img):
            img = child.get("url", "") or ""

        # Capture content:encoded HTML (may contain <img>)
        if not encoded_html and (ltag.endswith("}encoded") or ltag.endswith("encoded")):
            encoded_html = child.text or ""

        if img and encoded_html:
            # We can stop early only after we have some image candidate.
            break

    # Some feeds put image tags inside HTML descriptions.
    if not img:
        img = _extract_first_img_src(raw_desc)
    if not img and encoded_html:
        img = _extract_first_img_src(encoded_html)
    if not img:
        # As a last attempt, look for social preview images in the HTML.
        img = _extract_meta_image(raw_desc) or _extract_meta_image(encoded_html)

    if not title or not link:
        return None

    return {
        "title":    title[:120],
        "url":      link.strip(),
        "summary":  desc[:200] if desc else '',
        "image":    img,
        "source":   source_name,
        "priority": SOURCE_PRIORITY.get(source_name, 99),
        "pubDate":  pub,
        "pubTs":    _parse_pubdate_ts(pub),
    }


async def _fetch_rss(name: str, url: str, source_name: str, query: str) -> list[dict]:
    try:
        async with httpx.AsyncClient(timeout=4.5, follow_redirects=True,
                                      headers={"User-Agent": "GitLearn/2.0 RSS reader"}) as c:
            r = await c.get(url)
            r.raise_for_status()
        root = ET.fromstring(r.text)
        # handle Atom vs RSS
        ns = ''
        if root.tag.startswith('{'):
            ns = root.tag.split('}')[0] + '}'
        items = root.findall('.//item') or root.findall(f'.//{ns}entry')

        results = []
        for item in items[:30]:
            parsed = _parse_rss_item(item, source_name)
            if not parsed:
                continue
            if not _is_relevant_article(parsed, query):
                continue
            results.append(parsed)
        return results
    except Exception:
        return []


def _dedupe_news(articles: list[dict]) -> list[dict]:
    """Remove duplicates by title similarity, keeping highest priority source."""
    seen: dict[str, dict] = {}
    for a in articles:
        # normalize title for comparison
        key = _re.sub(r'[^a-z0-9 ]', '', a['title'].lower())[:60]
        if key not in seen or a['priority'] < seen[key]['priority']:
            seen[key] = a
    # Prefer trusted/popular sources first, then newer posts.
    return sorted(seen.values(), key=lambda x: (x['priority'], -x.get('pubTs', 0)))


@app.get("/api/news")
async def search_news(q: str = Query("", alias="q")):
    """Fetch news from trusted RSS sources, filter by query, dedupe."""
    q_norm = (q or "").strip().lower()
    cache_key = f"news:{q_norm}"
    cached = _news_cache.get(cache_key)
    if cached:
        age = datetime.now(timezone.utc).timestamp() - cached.get("ts", 0)
        if age < NEWS_CACHE_TTL_SECONDS:
            return cached["payload"]

    # Parallel fetch from all configured sources
    tasks = [_fetch_rss(name, url, source, q_norm) for name, url, source in TRUSTED_RSS_FEEDS]
    results_nested = await asyncio.gather(*tasks)
    all_articles: list[dict] = []
    for r in results_nested:
        all_articles.extend(r)

    deduped = _dedupe_news(all_articles)
    top_items = deduped[:24]

    # Resolve missing images from the article page with limited parallelism.
    sem = asyncio.Semaphore(6)

    async def _bounded_resolve(a: dict) -> dict:
        async with sem:
            return await _resolve_article_image(a, q_norm)

    enriched = await asyncio.gather(*[_bounded_resolve(a) for a in top_items])

    payload = {"total": len(deduped), "items": enriched}
    _news_cache[cache_key] = {
        "ts": datetime.now(timezone.utc).timestamp(),
        "payload": payload,
    }
    return payload


class NewsArticle(BaseModel):
    title:   str
    summary: str
    url:     str
    source:  str

@app.post("/api/news/summarize")
async def summarize_news_article(article: NewsArticle):
    """Use Claude to turn RSS snippet into structured, readable article summary."""
    cache_key = f"news_summary:{article.url}"
    if cache_key in _ai_cache:
        return _ai_cache[cache_key]

    client = _make_client()
    prompt = f"""You are a tech journalist summarizer. Given article metadata, produce a clear structured summary.

Source: {article.source}
Title: {article.title}
Snippet: {article.summary}

Return ONLY valid JSON (no markdown fences):
{{
  "overview": "2-3 sentence plain-English overview",
  "sections": [
    {{ "heading": "What Happened",  "text": "1-2 sentences" }},
    {{ "heading": "Why It Matters", "text": "1-2 sentences" }},
    {{ "heading": "Key Facts",      "text": "1-2 sentences with specific details" }},
    {{ "heading": "Conclusion",     "text": "1 sentence takeaway" }}
  ],
  "tags": ["tag1", "tag2", "tag3"]
}}

Rules: Do NOT invent facts not in the title/snippet. Keep each section short and readable.
"""
    message = client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=600,
        messages=[{"role": "user", "content": prompt}],
    )
    raw = message.content[0].text.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1].rsplit("```", 1)[0]
    result = json.loads(raw)
    _ai_cache[cache_key] = result
    return result


@app.get("/api/suggest")
async def suggest(q: str = Query(..., min_length=1)):
    """Return combined autocomplete suggestions: repos + news headlines."""
    # Fetch repos (top 5) and news (top 5) concurrently
    repo_task  = search_repos(q=q, lang='', page=1, per_page=5)
    news_task  = search_news(q=q)
    repos_data, news_data = await asyncio.gather(repo_task, news_task)

    suggestions = []
    for r in repos_data.get("items", [])[:5]:
        suggestions.append({
            "type":     "repo",
            "label":    r["full_name"],
            "sublabel": r["description"][:60] if r["description"] else "",
            "language": r["language"],
            "stars":    r["stars"],
            "url":      r["html_url"],
            "owner":    r["owner"],
            "repo":     r["repo"],
        })
    for n in news_data.get("items", [])[:5]:
        suggestions.append({
            "type":   "news",
            "label":  n["title"],
            "source": n["source"],
            "image":  n["image"],
            "url":    n["url"],
        })
    return {"suggestions": suggestions}
