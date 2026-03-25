import { Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'
import Home from './pages/Home.jsx'
import LibraryPage from './pages/LibraryPage.jsx'
import LearnPage from './pages/LearnPage.jsx'
import QuizPage from './pages/QuizPage.jsx'
import PracticePage from './pages/PracticePage.jsx'
import NewsDetailPage from './pages/NewsDetailPage.jsx'
import ReposPage from './pages/ReposPage.jsx'
import NewsPage from './pages/NewsPage.jsx'

export default function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/"                      element={<Home />} />
        <Route path="/library"               element={<LibraryPage />} />
        <Route path="/repos"                 element={<ReposPage />} />
        <Route path="/news"                  element={<NewsPage />} />
        <Route path="/learn/:owner/:repo"    element={<LearnPage />} />
        <Route path="/quiz/:owner/:repo"     element={<QuizPage />} />
        <Route path="/practice/:owner/:repo" element={<PracticePage />} />
        <Route path="/news/:id"              element={<NewsDetailPage />} />
      </Routes>
    </>
  )
}
