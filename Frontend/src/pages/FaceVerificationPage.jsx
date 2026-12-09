import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Camera,
  VideoOff,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Info,
  ScanFace,
  UserCheck,
} from 'lucide-react';
import {
  VERIFICATION_STATUSES,
  isVerificationBackendConfigured,
  getVerificationUserContext,
  getVerificationState,
  submitFaceVerification,
} from '../services/verificationService';
import './AuthPages.css';
import './FaceVerification.css';

function FaceVerificationPage() {
  const navigate = useNavigate();
  const [userCtx] = useState(() => getVerificationUserContext());
  const [verificationState] = useState(() => getVerificationState());

  const [cameraConsent, setCameraConsent] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const [capturedImage, setCapturedImage] = useState('');
  const [selfieConfirmed, setSelfieConfirmed] = useState(false);

  const [livenessStatus, setLivenessStatus] = useState('Liveness Check Pending');
  const [faceMatchStatus, setFaceMatchStatus] = useState('Face Match Pending');
  const [demoOutcome, setDemoOutcome] = useState('verified');

  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!userCtx) {
      navigate('/register', { replace: true });
      return;
    }
    const idStatus = verificationState.identity.status;
    if (
      idStatus === VERIFICATION_STATUSES.NOT_STARTED ||
      idStatus === VERIFICATION_STATUSES.REJECTED
    ) {
      navigate('/identity-verification', { replace: true });
      return;
    }
    if (verificationState.face.status === VERIFICATION_STATUSES.MANUAL_REVIEW) {
      navigate('/verification-status', { replace: true });
    }
  }, [userCtx, verificationState, navigate]);

  useEffect(() => {
    return () => {
      stopCameraTracks();
    };
  }, [stopCameraTracks]);

  const handleStartCamera = async () => {
    if (!cameraConsent) return;
    setCameraError('');
    setSubmitError('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera access is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch (err) {
      setCameraError(
        err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Please allow camera access in your browser settings.'
          : 'Unable to access camera. Please check your device camera and try again.'
      );
      stopCameraTracks();
    }
  };

  const handleCaptureSelfie = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setCapturedImage(dataUrl);
      setSelfieConfirmed(false);
      setLivenessStatus('Liveness Check Pending');
      setFaceMatchStatus('Face Match Pending');
      stopCameraTracks();
    }
  };

  const handleRetake = () => {
    setCapturedImage('');
    setSelfieConfirmed(false);
    setLivenessStatus('Liveness Check Pending');
    setFaceMatchStatus('Face Match Pending');
    setSubmitError('');
  };

  const handleConfirmSelfie = () => {
    setSelfieConfirmed(true);
    setSubmitError('');
    if (!isVerificationBackendConfigured()) {
      if (demoOutcome === 'liveness_failed') {
        setLivenessStatus('Liveness Check Failed');
        setFaceMatchStatus('Face Match Pending');
      } else if (demoOutcome === 'match_failed') {
        setLivenessStatus('Liveness Check Successful');
        setFaceMatchStatus('Face Match Failed');
      } else if (demoOutcome === 'manual_review') {
        setLivenessStatus('Liveness Check Successful');
        setFaceMatchStatus('Face Match Pending');
      } else {
        setLivenessStatus('Liveness Check Successful');
        setFaceMatchStatus('Face Match Successful');
      }
    }
  };

  const handleDemoOutcomeChange = (value) => {
    setDemoOutcome(value);
    if (selfieConfirmed && !isVerificationBackendConfigured()) {
      if (value === 'liveness_failed') {
        setLivenessStatus('Liveness Check Failed');
        setFaceMatchStatus('Face Match Pending');
      } else if (value === 'match_failed') {
        setLivenessStatus('Liveness Check Successful');
        setFaceMatchStatus('Face Match Failed');
      } else if (value === 'manual_review') {
        setLivenessStatus('Liveness Check Successful');
        setFaceMatchStatus('Face Match Pending');
      } else {
        setLivenessStatus('Liveness Check Successful');
        setFaceMatchStatus('Face Match Successful');
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (!cameraConsent) {
      setSubmitError('Please provide camera consent first.');
      return;
    }
    if (!capturedImage || !selfieConfirmed) {
      setSubmitError('Please capture your selfie and click Continue to confirm it.');
      return;
    }

    setIsSubmitting(true);
    try {
      await submitFaceVerification({
        consentGiven: cameraConsent,
        selfieConfirmed,
        demoOutcome,
      });
      navigate('/verification-status');
    } catch (err) {
      setSubmitError(err.message || 'Unable to submit face verification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!userCtx) return null;

  return (
    <section className="auth-section face-section">
      <div className="auth-card face-card">
        <div className="auth-header face-header">
          <Link to="/" className="face-brand-lockup" aria-label="Cozykin Stays Home">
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

          <span className="section-badge">Step 2 of 2 • Live Selfie</span>
          <h1>Face Verification</h1>
          <p>
            Complete your face verification to confirm that the person submitting the request
            matches the identity document.
          </p>
        </div>

        {!isVerificationBackendConfigured() && (
          <div className="demo-warning-banner">
            <Info size={17} />
            <span>
              <strong>DEMO – Not Real Government ID or Biometric Verification.</strong> Liveness
              detection and face matching are simulated for testing; no biometric templates are
              stored.
            </span>
          </div>
        )}

        {/* Camera Consent */}
        <div className="face-consent-box">
          <p className="face-consent-text">
            Cozykin Stays needs access to your camera to capture a live selfie for identity
            verification.
          </p>
          <label className="face-consent-check">
            <input
              type="checkbox"
              checked={cameraConsent}
              onChange={(e) => {
                setCameraConsent(e.target.checked);
                if (!e.target.checked) stopCameraTracks();
              }}
            />
            <span>I consent to camera access for live selfie capture.</span>
          </label>

          {!capturedImage && (
            <div className="face-camera-controls">
              {!cameraActive ? (
                <button
                  type="button"
                  className="btn btn-navy"
                  disabled={!cameraConsent}
                  onClick={handleStartCamera}
                >
                  <Camera size={17} />
                  <span>Start Camera</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleCaptureSelfie}
                  >
                    <Camera size={17} />
                    <span>Capture Selfie</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={stopCameraTracks}
                  >
                    <VideoOff size={17} />
                    <span>Stop Camera</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {cameraError && (
          <div className="face-error-banner" role="alert">
            <AlertCircle size={18} />
            <span>{cameraError}</span>
          </div>
        )}

        {/* Live Video or Captured Preview */}
        {cameraActive && !capturedImage && (
          <div className="face-viewport-wrap">
            <video ref={videoRef} autoPlay playsInline muted className="face-video-preview" />
          </div>
        )}

        <canvas ref={canvasRef} className="face-hidden-canvas" />

        {capturedImage && (
          <div className="face-captured-panel">
            <img src={capturedImage} alt="Captured selfie preview" className="face-captured-img" />
            <div className="face-captured-actions">
              <button type="button" className="btn btn-outline" onClick={handleRetake}>
                <RefreshCw size={16} />
                <span>Retake Selfie</span>
              </button>
              {!selfieConfirmed && (
                <button type="button" className="btn btn-primary" onClick={handleConfirmSelfie}>
                  <CheckCircle2 size={16} />
                  <span>Continue</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Liveness & Face Matching Statuses */}
        <div className="face-checks-grid">
          <div className="face-check-card">
            <div className="face-check-head">
              <ScanFace size={18} />
              <h3>Liveness Detection</h3>
            </div>
            <p className="face-check-note">
              {isVerificationBackendConfigured()
                ? 'Evaluated via authorized verification provider.'
                : 'Simulated liveness verification flow (DEMO).'}
            </p>
            <span
              className={`face-status-pill ${
                livenessStatus.includes('Successful')
                  ? 'success'
                  : livenessStatus.includes('Failed')
                  ? 'failed'
                  : 'pending'
              }`}
            >
              {livenessStatus}
            </span>
          </div>

          <div className="face-check-card">
            <div className="face-check-head">
              <UserCheck size={18} />
              <h3>Face Matching</h3>
            </div>
            <p className="face-check-note">
              {isVerificationBackendConfigured()
                ? 'Compares live selfie with ID document photo via provider.'
                : 'Simulated ID-to-selfie match result (DEMO).'}
            </p>
            <span
              className={`face-status-pill ${
                faceMatchStatus.includes('Successful')
                  ? 'success'
                  : faceMatchStatus.includes('Failed')
                  ? 'failed'
                  : 'pending'
              }`}
            >
              {faceMatchStatus}
            </span>
          </div>
        </div>

        {!isVerificationBackendConfigured() && (
          <div className="form-group face-demo-select-group">
            <label htmlFor="face-demo-outcome">DEMO Simulated Verification Outcome</label>
            <select
              id="face-demo-outcome"
              value={demoOutcome}
              onChange={(e) => handleDemoOutcomeChange(e.target.value)}
            >
              <option value="verified">DEMO: Liveness &amp; Face Match Successful (Verified)</option>
              <option value="liveness_failed">DEMO: Liveness Check Failed (Rejected)</option>
              <option value="match_failed">DEMO: Face Match Failed (Rejected)</option>
              <option value="manual_review">DEMO: Manual Review Required</option>
            </select>
          </div>
        )}

        {submitError && (
          <div className="face-error-banner" role="alert">
            <AlertCircle size={18} />
            <span>{submitError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <button
            type="submit"
            className="btn btn-primary face-submit-btn"
            disabled={!cameraConsent || !selfieConfirmed || isSubmitting}
          >
            <ShieldCheck size={18} />
            <span>{isSubmitting ? 'Submitting...' : 'Submit Verification'}</span>
          </button>
        </form>
      </div>
    </section>
  );
}

export default FaceVerificationPage;
