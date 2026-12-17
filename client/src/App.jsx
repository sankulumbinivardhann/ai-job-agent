import { Outlet, Route, Routes } from 'react-router';
import Navbar from '@/components/layout/Navbar.jsx';
import Footer from '@/components/layout/Footer.jsx';
import ProtectedRoute from '@/routes/ProtectedRoute.jsx';
import Landing from '@/pages/Landing.jsx';
import Dashboard from '@/pages/Dashboard.jsx';
import NotFound from '@/pages/NotFound.jsx';
import SearchRun from '@/pages/SearchRun.jsx';
import Results from '@/pages/Results.jsx';
import MyJobs from '@/pages/MyJobs.jsx';
import History from '@/pages/History.jsx';
import CoverLetter from '@/pages/CoverLetter.jsx';

function AppLayout() {
  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <Navbar />
      <Outlet />
      <Footer />
    </>
  );
}

export default function App() {
  return (
    <Routes>
      {/* Sign-in screen has its own full-screen layout (no navbar or footer) */}
      <Route index element={<Landing />} />
      <Route element={<AppLayout />}>
        <Route element={<ProtectedRoute />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="search/:id" element={<SearchRun />} />
          <Route path="search/:id/results" element={<Results />} />
          <Route path="my-jobs" element={<MyJobs />} />
          <Route path="history" element={<History />} />
          <Route path="letters/:id" element={<CoverLetter />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
