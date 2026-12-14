import { isApiEnabled } from './services/apiClient';
import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar/Navbar';
import Footer from './components/Footer/Footer';
import HomePage from './pages/HomePage';
import AboutPage from './pages/AboutPage';
import FindRoomPage from './pages/FindRoomPage';
import FindRoommatePage from './pages/FindRoommatePage';
import HowItWorksPage from './pages/HowItWorksPage';
import SafetyPage from './pages/SafetyPage';
import LocationPage from './pages/LocationPage';
import ContactPage from './pages/ContactPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import OTPVerificationPage from './pages/OTPVerificationPage';
import IdentityVerificationPage from './pages/IdentityVerificationPage';
import FaceVerificationPage from './pages/FaceVerificationPage';
import VerificationStatusPage from './pages/VerificationStatusPage';
import RegistrationSuccessPage from './pages/RegistrationSuccessPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import LegalPage from './pages/LegalPage';
const LiveDashboard = React.lazy(() => import('./live/Dashboard'));
const UserDashboard = React.lazy(() => import('./pages/dashboards/UserDashboard'));
const AdminDashboard = React.lazy(() => import('./pages/dashboards/AdminDashboard'));
const SuperAdminDashboard = React.lazy(() => import('./pages/dashboards/SuperAdminDashboard'));
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Navbar />
        <main>
          <React.Suspense fallback={<p className="container section">Loading…</p>}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/find-room" element={<FindRoomPage />} />
              <Route path="/find-roommate" element={<FindRoommatePage />} />
              <Route path="/how-it-works" element={<HowItWorksPage />} />
              <Route path="/safety" element={<SafetyPage />} />
              <Route path="/location" element={<LocationPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/otp-verification" element={<OTPVerificationPage />} />
              <Route
                path="/identity-verification"
                element={
                  isApiEnabled() ? (
                    <Navigate to="/user-dashboard?tab=Verification" replace />
                  ) : (
                    <IdentityVerificationPage />
                  )
                }
              />
              <Route
                path="/face-verification"
                element={
                  isApiEnabled() ? (
                    <Navigate to="/user-dashboard?tab=Verification" replace />
                  ) : (
                    <FaceVerificationPage />
                  )
                }
              />
              <Route
                path="/verification-status"
                element={
                  isApiEnabled() ? (
                    <Navigate to="/user-dashboard?tab=Verification" replace />
                  ) : (
                    <VerificationStatusPage />
                  )
                }
              />
              <Route path="/registration-success" element={<RegistrationSuccessPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route
                path="/user-dashboard"
                element={
                  <ProtectedRoute allowedRoles={['user']}>
                    {isApiEnabled() ? <LiveDashboard /> : <UserDashboard />}
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin-dashboard"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    {isApiEnabled() ? <LiveDashboard /> : <AdminDashboard />}
                  </ProtectedRoute>
                }
              />
              <Route
                path="/super-admin-dashboard"
                element={
                  <ProtectedRoute allowedRoles={['superadmin']}>
                    {isApiEnabled() ? <LiveDashboard /> : <SuperAdminDashboard />}
                  </ProtectedRoute>
                }
              />
              <Route
                path="/privacy-policy"
                element={
                  <LegalPage
                    title="Privacy Policy"
                    subtitle="How Cozykin Stays handles and protects your personal information."
                    type="privacy"
                  />
                }
              />
              <Route
                path="/terms"
                element={
                  <LegalPage
                    title="Terms and Conditions"
                    subtitle="Guidelines for using Cozykin Stays safely and responsibly."
                    type="terms"
                  />
                }
              />
            </Routes>
          </React.Suspense>
        </main>
        <Footer />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
