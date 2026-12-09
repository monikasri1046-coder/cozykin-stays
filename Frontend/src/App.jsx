import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar/Navbar';
import Footer from './components/Footer/Footer';
import HomePage from './pages/HomePage';
import AboutPage from './pages/AboutPage';
import FindRoomPage from './pages/FindRoomPage';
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
import UserDashboard from './pages/dashboards/UserDashboard';
import AdminDashboard from './pages/dashboards/AdminDashboard';
import SuperAdminDashboard from './pages/dashboards/SuperAdminDashboard';
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';

function RoommateRouteRedirect() {
  const { isAuthenticated, user, getDashboardPath } = useAuth();
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={{ from: '/user-dashboard?tab=find-roommates' }}
        replace
      />
    );
  }
  return (
    <Navigate
      to={
        user?.role === 'user'
          ? '/user-dashboard?tab=find-roommates'
          : getDashboardPath()
      }
      replace
    />
  );
}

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
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/find-room" element={<FindRoomPage />} />
            <Route path="/find-roommate" element={<RoommateRouteRedirect />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/safety" element={<SafetyPage />} />
            <Route path="/location" element={<LocationPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/otp-verification" element={<OTPVerificationPage />} />
            <Route path="/identity-verification" element={<IdentityVerificationPage />} />
            <Route path="/face-verification" element={<FaceVerificationPage />} />
            <Route path="/verification-status" element={<VerificationStatusPage />} />
            <Route path="/registration-success" element={<RegistrationSuccessPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route
              path="/user-dashboard"
              element={
                <ProtectedRoute allowedRoles={['user']}>
                  <UserDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin-dashboard"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/super-admin-dashboard"
              element={
                <ProtectedRoute allowedRoles={['superadmin']}>
                  <SuperAdminDashboard />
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
        </main>
        <Footer />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
