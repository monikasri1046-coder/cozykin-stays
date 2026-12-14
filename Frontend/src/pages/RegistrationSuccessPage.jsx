import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Mail, Smartphone, LogIn } from 'lucide-react';
import { getCompletedRegistration, maskEmail, maskMobile } from '../services/otpService';
import './AuthPages.css';
import './RegistrationSuccess.css';

function RegistrationSuccessPage() {
  const navigate = useNavigate();
  const [completedReg] = useState(() => getCompletedRegistration());

  useEffect(() => {
    if (!completedReg) {
      navigate('/register', { replace: true });
    }
  }, [completedReg, navigate]);

  if (!completedReg) {
    return null;
  }

  return (
    <section className="auth-section reg-success-section">
      <div className="auth-card reg-success-card">
        <Link to="/" className="reg-success-brand" aria-label="Cozykin Stays Home">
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

        <div className="reg-success-icon-wrap" aria-hidden="true">
          <CheckCircle2 size={46} />
        </div>

        <h1>Registration Successful!</h1>
        <p className="reg-success-message">
          Your Cozykin Stays account has been created successfully. Your email address and mobile
          number have been verified.
        </p>

        <div className="reg-success-status-list">
          <div className="reg-success-status-item">
            <div className="status-left">
              <Mail size={18} />
              <div>
                <span>Verified Email</span>
                <strong>{maskEmail(completedReg.email)}</strong>
              </div>
            </div>
            <span className="verified-pill">
              <CheckCircle2 size={14} />
              Verified
            </span>
          </div>

          <div className="reg-success-status-item">
            <div className="status-left">
              <Smartphone size={18} />
              <div>
                <span>Verified Mobile</span>
                <strong>{maskMobile(completedReg.mobile)}</strong>
              </div>
            </div>
            <span className="verified-pill">
              <CheckCircle2 size={14} />
              Verified
            </span>
          </div>
        </div>

        <p>
          Next, sign in to verify your identity. If your ID photo is outdated, request assisted
          review or use a newer document.
        </p>
        <Link to="/login" className="btn btn-primary reg-success-login-btn">
          <LogIn size={18} />
          Go to Login
        </Link>
      </div>
    </section>
  );
}

export default RegistrationSuccessPage;
