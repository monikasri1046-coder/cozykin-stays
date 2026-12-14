import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, LogIn, AlertCircle, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateIdentifier, getDashboardPathByRole } from '../services/authService';
import './AuthPages.css';
import './Login.css';

function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isAuthenticated, user } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [authError, setAuthError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDemoInfo, setShowDemoInfo] = useState(false);

  useEffect(() => {
    if (isAuthenticated && user?.role) {
      navigate(getDashboardPathByRole(user.role), { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  const validateForm = (nextIdentifier = identifier, nextPassword = password) => {
    const nextErrors = {};
    const idErr = validateIdentifier(nextIdentifier);
    if (idErr) {
      nextErrors.identifier = idErr;
    }
    if (!nextPassword) {
      nextErrors.password = 'Password is required.';
    }
    return nextErrors;
  };

  const handleIdentifierChange = (e) => {
    const val = e.target.value;
    setIdentifier(val);
    setTouched((prev) => ({ ...prev, identifier: true }));
    setAuthError('');
    setErrors(validateForm(val, password));
  };

  const handlePasswordChange = (e) => {
    const val = e.target.value;
    setPassword(val);
    setTouched((prev) => ({ ...prev, password: true }));
    setAuthError('');
    setErrors(validateForm(identifier, val));
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors(validateForm());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ identifier: true, password: true });

    const validationErrors = validateForm();
    setErrors(validationErrors);
    setAuthError('');

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const authenticatedUser = await login({
        identifier,
        password,
        rememberMe,
      });
      const redirectTarget =
        authenticatedUser.role === 'user' &&
        ['Pending', 'Under Review', 'Rejected'].includes(authenticatedUser.verificationStatus)
          ? '/user-dashboard?tab=Verification'
          : authenticatedUser.role === 'user' && location.state?.from
            ? location.state.from
            : getDashboardPathByRole(authenticatedUser.role);
      navigate(redirectTarget, {
        replace: true,
      });
    } catch (err) {
      setAuthError(err.message || 'Invalid credentials. Please check your details and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const showError = (field) => Boolean(touched[field] && errors[field]);

  return (
    <section className="auth-section login-section">
      <div className="auth-card login-card">
        <div className="auth-header login-header">
          <Link to="/" className="login-brand-lockup" aria-label="Cozykin Stays Home">
            <span className="brand-logo" aria-hidden="true">
              <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="36" height="36" rx="10" fill="#0F2942" />
                <path
                  d="M18 7L7 16.2V28.5C7 29.05 7.45 29.5 8 29.5H14.5V22C14.5 21.17 15.17 20.5 16 20.5H20C20.83 20.5 21.5 21.17 21.5 22V29.5H28C28.55 29.5 29 29.05 29 28.5V16.2L18 7Z"
                  fill="#2DD4BF"
                />
                <circle cx="18" cy="14.5" r="2.2" fill="#0F2942" />
              </svg>
            </span>
            <span className="brand-name">Cozykin Stays</span>
          </Link>

          <h1>Welcome Back!</h1>
          <p>
            Log in to Cozykin Stays and discover comfortable accommodation and connect with the
            right roommate.
          </p>
        </div>

        {authError && (
          <div className="login-error-banner" role="alert">
            <AlertCircle size={18} />
            <span>{authError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="login-identifier">Email Address / Mobile Number</label>
            <div className={`login-input-wrap ${showError('identifier') ? 'has-error' : ''}`}>
              <Mail size={17} className="login-field-icon" aria-hidden="true" />
              <input
                id="login-identifier"
                name="identifier"
                type="text"
                autoComplete="username"
                placeholder="you@example.com or 9876543210"
                value={identifier}
                onChange={handleIdentifierChange}
                onBlur={() => handleBlur('identifier')}
              />
            </div>
            {showError('identifier') && <p className="login-field-error">{errors.identifier}</p>}
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <div
              className={`login-input-wrap password-input-wrap ${
                showError('password') ? 'has-error' : ''
              }`}
            >
              <Lock size={17} className="login-field-icon" aria-hidden="true" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={handlePasswordChange}
                onBlur={() => handleBlur('password')}
              />
              <button
                type="button"
                className="password-toggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {showError('password') && <p className="login-field-error">{errors.password}</p>}
          </div>

          <div className="login-options-row">
            <label className="remember-me-label">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Remember Me</span>
            </label>

            <Link to="/forgot-password" className="forgot-password-link">
              Forgot Password?
            </Link>
          </div>

          <button
            type="submit"
            className="btn btn-primary login-submit-btn"
            disabled={isSubmitting}
          >
            <LogIn size={18} />
            {isSubmitting ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <p className="auth-footer-text">
          Don&apos;t have an account? <Link to="/register">Create New Account</Link>
        </p>

        {import.meta.env.VITE_DEMO_MODE === 'true' && (
          <div className="demo-auth-box">
            <button
              type="button"
              className="demo-auth-toggle"
              onClick={() => setShowDemoInfo((prev) => !prev)}
              aria-expanded={showDemoInfo}
            >
              <Info size={15} />
              <span>{showDemoInfo ? 'Hide Demo Credentials' : 'View Demo Test Credentials'}</span>
            </button>

            {showDemoInfo && (
              <div className="demo-auth-list">
                <p className="demo-auth-note">
                  Development test accounts (role is assigned automatically by the auth service):
                </p>
                <ul>
                  <li>
                    <strong>User:</strong> <code>user@cozykin.com</code> / <code>User@1234</code>
                  </li>
                  <li>
                    <strong>Admin:</strong> <code>admin@cozykin.com</code> / <code>Admin@1234</code>
                  </li>
                  <li>
                    <strong>Super Admin:</strong> <code>superadmin@cozykin.com</code> /{' '}
                    <code>Super@1234</code>
                  </li>
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default LoginPage;
