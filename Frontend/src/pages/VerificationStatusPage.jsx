import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldAlert,
  RefreshCw,
  FileSearch,
  LogIn,
  ArrowRight,
  Info,
} from 'lucide-react';
import {
  VERIFICATION_STATUSES,
  MAX_FACE_RETRIES,
  isVerificationBackendConfigured,
  getVerificationUserContext,
  getVerificationState,
  retryFaceVerification,
  requestManualReview,
} from '../services/verificationService';
import './AuthPages.css';
import './VerificationStatus.css';

function getStatusClassName(status) {
  switch (status) {
    case VERIFICATION_STATUSES.VERIFIED:
      return 'status-verified';
    case VERIFICATION_STATUSES.PENDING:
      return 'status-pending';
    case VERIFICATION_STATUSES.REJECTED:
      return 'status-rejected';
    case VERIFICATION_STATUSES.MANUAL_REVIEW:
      return 'status-manual';
    default:
      return 'status-not-started';
  }
}

function VerificationStatusPage() {
  const navigate = useNavigate();
  const [userCtx] = useState(() => getVerificationUserContext());
  const [state, setState] = useState(() => getVerificationState());

  const [showManualForm, setShowManualForm] = useState(false);
  const [manualExplanation, setManualExplanation] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (!userCtx) {
      navigate('/register', { replace: true });
    }
  }, [userCtx, navigate]);

  if (!userCtx) return null;

  const isOverallVerified = state.overallStatus === VERIFICATION_STATUSES.VERIFIED;
  const isManualReview = state.overallStatus === VERIFICATION_STATUSES.MANUAL_REVIEW;
  const isFaceRejected = state.face.status === VERIFICATION_STATUSES.REJECTED;
  const retriesLeft = Math.max(0, MAX_FACE_RETRIES - (state.face.retryCount || 0));

  const handleRetry = async () => {
    setActionError('');
    setActionMessage('');
    setIsProcessing(true);
    try {
      const updated = await retryFaceVerification();
      setState(updated);
      navigate('/face-verification');
    } catch (err) {
      setActionError(err.message || 'Unable to initiate retry.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleManualReviewSubmit = async (e) => {
    e.preventDefault();
    setActionError('');
    setActionMessage('');
    setIsProcessing(true);
    try {
      const updated = await requestManualReview(manualExplanation);
      setState(updated);
      setShowManualForm(false);
      setManualExplanation('');
      setActionMessage('Your request has been submitted for manual review.');
    } catch (err) {
      setActionError(err.message || 'Unable to submit manual review request.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <section className="auth-section vs-section">
      <div className="auth-card vs-card">
        <div className="auth-header vs-header">
          <Link to="/" className="vs-brand-lockup" aria-label="Cozykin Stays Home">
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

          <span className="section-badge">Verification Summary</span>
          <h1>Verification Status</h1>
          <p>Track your Identity Verification, Face Verification, and overall account status.</p>
        </div>

        {!isVerificationBackendConfigured() && (
          <div className="demo-warning-banner">
            <Info size={17} />
            <span>
              <strong>DEMO – Not Real Government ID or Biometric Verification.</strong> Statuses shown
              below are simulated for testing.
            </span>
          </div>
        )}

        {/* Overall Banner */}
        <div className={`vs-overall-banner ${getStatusClassName(state.overallStatus)}`}>
          <div className="vs-overall-top">
            <div>
              <span className="vs-overall-label">Overall Verification Status</span>
              <h2>{state.overallStatus}</h2>
            </div>
            <span className={`vs-badge ${getStatusClassName(state.overallStatus)}`}>
              {state.overallStatus}
            </span>
          </div>

          {isOverallVerified && (
            <p className="vs-overall-msg">
              <CheckCircle2 size={17} />
              <span>Your identity and face have been successfully verified!</span>
            </p>
          )}

          {isManualReview && (
            <p className="vs-overall-msg">
              <Clock size={17} />
              <span>
                Your verification requires manual review. Our verification team will review your
                request.
              </span>
            </p>
          )}

          {state.overallStatus === VERIFICATION_STATUSES.REJECTED && (
            <p className="vs-overall-msg">
              <AlertCircle size={17} />
              <span>
                {state.face.rejectionReason ||
                  state.identity.rejectionReason ||
                  'Verification failed. Please review your options below.'}
              </span>
            </p>
          )}
        </div>

        {/* Separate Identity & Face Status Cards */}
        <div className="vs-cards-grid">
          <div className="vs-detail-card">
            <div className="vs-detail-head">
              <h3>Identity Verification</h3>
              <span className={`vs-badge ${getStatusClassName(state.identity.status)}`}>
                {state.identity.status}
              </span>
            </div>
            <p className="vs-detail-meta">
              Document: <strong>{state.identity.documentType || 'Not Submitted'}</strong>
            </p>
            {state.identity.providerReference && (
              <p className="vs-detail-meta">
                Reference: <code>{state.identity.providerReference}</code>
              </p>
            )}
            {state.identity.rejectionReason && (
              <p className="vs-rejection-text">{state.identity.rejectionReason}</p>
            )}
          </div>

          <div className="vs-detail-card">
            <div className="vs-detail-head">
              <h3>Face Verification</h3>
              <span className={`vs-badge ${getStatusClassName(state.face.status)}`}>
                {state.face.status}
              </span>
            </div>
            <p className="vs-detail-meta">
              Liveness: <strong>{state.face.livenessStatus}</strong>
            </p>
            <p className="vs-detail-meta">
              Face Match: <strong>{state.face.faceMatchStatus}</strong>
            </p>
            <p className="vs-detail-meta">
              Retries Used: <strong>{state.face.retryCount || 0}</strong> / {MAX_FACE_RETRIES}
            </p>
            {state.face.rejectionReason && (
              <p className="vs-rejection-text">{state.face.rejectionReason}</p>
            )}
          </div>
        </div>

        {actionMessage && (
          <div className="contact-success vs-action-msg" role="status">
            <CheckCircle2 size={18} />
            <span>{actionMessage}</span>
          </div>
        )}

        {actionError && (
          <div className="vs-error-banner" role="alert">
            <AlertCircle size={18} />
            <span>{actionError}</span>
          </div>
        )}

        {/* Retry & Manual Review Options when Face Verification fails */}
        {isFaceRejected && !isManualReview && (
          <div className="vs-recovery-box">
            <h3>
              <ShieldAlert size={18} />
              <span>Next Steps for Failed Verification</span>
            </h3>
            <p>
              You can retry live selfie capture ({retriesLeft}{' '}
              {retriesLeft === 1 ? 'retry' : 'retries'} remaining) or request a manual review by
              our verification team.
            </p>
            <div className="vs-recovery-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={retriesLeft === 0 || isProcessing}
                onClick={handleRetry}
              >
                <RefreshCw size={16} />
                <span>Retry Verification</span>
              </button>

              <button
                type="button"
                className="btn btn-outline"
                disabled={isProcessing}
                onClick={() => setShowManualForm((prev) => !prev)}
              >
                <FileSearch size={16} />
                <span>Request Manual Review</span>
              </button>
            </div>

            {showManualForm && (
              <form className="vs-manual-form" onSubmit={handleManualReviewSubmit}>
                <label htmlFor="vs-manual-notes">
                  Optional Explanation for Manual Review
                </label>
                <textarea
                  id="vs-manual-notes"
                  rows={3}
                  placeholder="Briefly explain any issue (e.g., lighting, glasses, ID photo age)..."
                  value={manualExplanation}
                  onChange={(e) => setManualExplanation(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn btn-navy"
                  disabled={isProcessing}
                >
                  Submit Manual Review Request
                </button>
              </form>
            )}
          </div>
        )}

        {/* Primary Next Action */}
        <div className="vs-footer-actions">
          {state.identity.status === VERIFICATION_STATUSES.NOT_STARTED && (
            <Link to="/identity-verification" className="btn btn-primary">
              <span>Start Identity Verification</span>
              <ArrowRight size={17} />
            </Link>
          )}

          {isOverallVerified && (
            <Link to="/registration-success" className="btn btn-primary">
              <span>Complete &amp; Continue</span>
              <ArrowRight size={17} />
            </Link>
          )}

          <Link to="/login" className="btn btn-outline">
            <LogIn size={16} />
            <span>Go to Login</span>
          </Link>
        </div>

        {/* Verification History */}
        <div className="vs-history-section">
          <h3>Verification History</h3>
          {state.history && state.history.length > 0 ? (
            <div className="vs-history-list">
              {state.history.map((item, idx) => (
                <div key={idx} className="vs-history-item">
                  <div className="vs-history-top">
                    <strong>{item.type}</strong>
                    <span className={`vs-badge ${getStatusClassName(item.status)}`}>
                      {item.status}
                    </span>
                  </div>
                  <p className="vs-history-note">{item.note}</p>
                  <span className="vs-history-date">
                    {new Date(item.date).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="vs-history-empty">No verification attempts recorded yet.</p>
          )}
        </div>
      </div>
    </section>
  );
}

export default VerificationStatusPage;
