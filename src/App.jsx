import { Routes, Route } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import EstimatePage from './pages/EstimatePage'
import PublicEstimatePage from './pages/PublicEstimatePage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/estimate/:id" element={<EstimatePage />} />
      <Route path="/share/:token" element={<PublicEstimatePage />} />
    </Routes>
  )
}