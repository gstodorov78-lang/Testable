import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

export const searchRepos  = (q, lang = '', page = 1) =>
  api.get('/search', { params: { q, lang, page, per_page: 12 } }).then(r => r.data)

export const getReadme    = (owner, repo) =>
  api.get(`/repo/${owner}/${repo}/readme`).then(r => r.data)

export const getFileTree  = (owner, repo) =>
  api.get(`/repo/${owner}/${repo}/tree`).then(r => r.data)

export const getFileContent = (owner, repo, path) =>
  api.get(`/repo/${owner}/${repo}/file`, { params: { path } }).then(r => r.data)

export const generateLearn = (payload) =>
  api.post('/generate/learn', payload).then(r => r.data)

export const generateQuiz = (payload) =>
  api.post('/generate/quiz', payload).then(r => r.data)

export const generatePractice = (payload) =>
  api.post('/generate/practice', payload).then(r => r.data)

export const suggestSearch = (q) =>
  api.get('/suggest', { params: { q } }).then(r => r.data)

export const searchNews = (q) =>
  api.get('/news', { params: { q } }).then(r => r.data)

export const summarizeNews = (payload) =>
  api.post('/news/summarize', payload).then(r => r.data)
