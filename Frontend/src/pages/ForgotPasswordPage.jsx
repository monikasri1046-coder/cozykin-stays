import { Action, Field } from '../live/shared';
import { isApiEnabled } from '../services/apiClient';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { validateIdentifier, requestPasswordReset } from '../services/authService';
import './AuthPages.css';
import './ForgotPassword.css';

function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState('');
  const [touched, setTouched] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (e) => {
    const val = e.target.value;
    setIdentifier(val);
    setTouched(true);
    setStatusMessage('');
    setError(validateIdentifier(val));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched(true);

    const validationError = validateIdentifier(identifier);
    setError(validationError);
    setStatusMessage('');

    if (validationError) return;

    setIsSubmitting(true);
    try {
      const msg = await requestPasswordReset(identifier);
      setStatusMessage(msg);
    } catch (err) {
      setError(err.message || 'Could not process recovery request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="auth-section forgot-section">
      <div className="auth-card forgot-card">
        <div className="auth-header forgot-header">
          <Link to="/" className="forgot-brand-lockup" aria-label="Cozykin Stays Home">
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

          <h1>Forgot Password?</h1>
          <p>
            Enter your registered email address or 10-digit mobile number to receive password
            recovery instructions.
          </p>
        </div>

        {statusMessage && (
          <div className="contact-success" role="status">
            <CheckCircle2 size={18} />
            <span>{statusMessage}</span>
          </div>
        )}

        {touched && error && !statusMessage && (
          <div className="forgot-error-banner" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {statusMessage && isApiEnabled() && (
          <Action
            path="/auth/reset-password"
            label="Set password"
            done={() => window.location.assign('/login')}
          >
            <Field type="email" name="email" value={identifier.includes('@') ? identifier : ''} />
            <Field name="otp" label="Email code" pattern="[0-9]{6}" />
            <Field name="newPassword" type="password" minLength="8" />
          </Action>
        )}
        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="forgot-identifier">Registered Email Address / Mobile Number</label>
            <div className={`forgot-input-wrap ${touched && error ? 'has-error' : ''}`}>
              <Mail size={17} className="forgot-field-icon" aria-hidden="true" />
              <input
                id="forgot-identifier"
                type="text"
                placeholder="you@example.com or 9876543210"
                value={identifier}
                onChange={handleChange}
                onBlur={() => {
                  setTouched(true);
                  setError(validateIdentifier(identifier));
                }}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary forgot-submit-btn"
            disabled={isSubmitting}
          >
            <Send size={17} />
            {isSubmitting ? 'Sending...' : 'Send Recovery Instructions'}
          </button>
        </form>

        <p className="auth-footer-text">
          <Link to="/login" className="back-to-login-link">
            <ArrowLeft size={15} />
            Back to Login
          </Link>
        </p>
      </div>
    </section>
  );
}

export default ForgotPasswordPage;
