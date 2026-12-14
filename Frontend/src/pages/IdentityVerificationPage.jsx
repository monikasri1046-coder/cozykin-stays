import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  FileText,
  Upload,
  X,
  Lock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Info,
} from 'lucide-react';
import {
  SUPPORTED_DOCUMENTS,
  VERIFICATION_STATUSES,
  isVerificationBackendConfigured,
  getVerificationUserContext,
  checkAgeEligibilityFromDob,
  submitIdentityVerification,
} from '../services/verificationService';
import './AuthPages.css';
import './IdentityVerification.css';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function validateUploadFile(file) {
  if (!file) return 'Please select a file.';
  const lower = file.name.toLowerCase();
  const validExt =
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.pdf');
  if (!ALLOWED_TYPES.includes(file.type) && !validExt) {
    return 'Only JPG, JPEG, PNG, or PDF files are accepted.';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'File size must be 5 MB or less.';
  }
  return '';
}

function IdentityVerificationPage() {
  const navigate = useNavigate();
  const [userCtx] = useState(() => getVerificationUserContext());

  const [documentType, setDocumentType] = useState('Aadhaar Card');
  const [frontFile, setFrontFile] = useState(null);
  const [frontPreview, setFrontPreview] = useState('');
  const [frontError, setFrontError] = useState('');

  const [backFile, setBackFile] = useState(null);
  const [backPreview, setBackPreview] = useState('');
  const [backError, setBackError] = useState('');

  const [demoOutcome, setDemoOutcome] = useState(VERIFICATION_STATUSES.VERIFIED);
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const frontInputRef = useRef(null);
  const backInputRef = useRef(null);

  useEffect(() => {
    if (!userCtx) {
      navigate('/register', { replace: true });
    }
  }, [userCtx, navigate]);

  if (!userCtx) {
    return null;
  }

  const ageCheck = checkAgeEligibilityFromDob(userCtx.dob);
  const selectedDocConfig =
    SUPPORTED_DOCUMENTS.find((doc) => doc.value === documentType) || SUPPORTED_DOCUMENTS[0];

  const handleFileSelect = (side, e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const err = validateUploadFile(file);
    if (side === 'front') {
      if (err) {
        setFrontFile(null);
        setFrontPreview('');
        setFrontError(err);
        return;
      }
      setFrontError('');
      setFrontFile(file);
      if (file.type === 'application/pdf') {
        setFrontPreview('PDF');
      } else {
        const reader = new FileReader();
        reader.onloadend = () =>
          setFrontPreview(typeof reader.result === 'string' ? reader.result : '');
        reader.readAsDataURL(file);
      }
    } else {
      if (err) {
        setBackFile(null);
        setBackPreview('');
        setBackError(err);
        return;
      }
      setBackError('');
      setBackFile(file);
      if (file.type === 'application/pdf') {
        setBackPreview('PDF');
      } else {
        const reader = new FileReader();
        reader.onloadend = () =>
          setBackPreview(typeof reader.result === 'string' ? reader.result : '');
        reader.readAsDataURL(file);
      }
    }
    setSubmitError('');
  };

  const handleRemoveFile = (side) => {
    if (side === 'front') {
      setFrontFile(null);
      setFrontPreview('');
      setFrontError('');
      if (frontInputRef.current) frontInputRef.current.value = '';
    } else {
      setBackFile(null);
      setBackPreview('');
      setBackError('');
      if (backInputRef.current) backInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (!ageCheck.eligible) {
      setSubmitError('Sorry, you are not eligible. Age must be between 18 and 40 years.');
      return;
    }

    if (!frontFile) {
      setFrontError('Front side of the selected ID document is required.');
      return;
    }

    if (selectedDocConfig.requiresBack && !backFile) {
      setBackError(`Back side is required for ${selectedDocConfig.label}.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await submitIdentityVerification({
        documentType,
        frontFileName: frontFile.name,
        backFileName: backFile ? backFile.name : '',
        demoOutcome,
      });

      if (result.identity?.status === VERIFICATION_STATUSES.REJECTED) {
        setSubmitError(
          result.identity.rejectionReason ||
            'DEMO: Identity verification was rejected. Please upload a valid document.'
        );
        return;
      }

      navigate('/face-verification');
    } catch (err) {
      setSubmitError(err.message || 'Unable to submit identity verification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="auth-section idv-section">
      <div className="auth-card idv-card">
        <div className="auth-header idv-header">
          <Link to="/" className="idv-brand-lockup" aria-label="Cozykin Stays Home">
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

          <span className="section-badge">Step 1 of 2 • Identity Check</span>
          <h1>Identity Verification</h1>
          <p>
            Verify your identity to create a safer and more trustworthy accommodation community.
          </p>
        </div>

        {!isVerificationBackendConfigured() && (
          <div className="demo-warning-banner">
            <Info size={17} />
            <span>
              <strong>DEMO – Not Real Government ID or Biometric Verification.</strong> Document
              review is simulated for college project testing until an authorized provider is
              connected.
            </span>
          </div>
        )}

        {/* Personal Information from existing account */}
        <div className="idv-info-panel">
          <h2>Personal Information (From Your Account)</h2>
          <div className="idv-info-grid">
            <div className="idv-info-item">
              <span>Full Name</span>
              <strong>{userCtx.fullName}</strong>
            </div>
            <div className="idv-info-item">
              <span>Date of Birth</span>
              <strong>
                {userCtx.dob} {ageCheck.age !== null ? `(${ageCheck.age} yrs)` : ''}
              </strong>
            </div>
            <div className="idv-info-item">
              <span>Email Address</span>
              <strong>{userCtx.email}</strong>
            </div>
            <div className="idv-info-item">
              <span>Mobile Number</span>
              <strong>{userCtx.mobile}</strong>
            </div>
          </div>

          <div className={`idv-age-banner ${ageCheck.eligible ? 'eligible' : 'ineligible'}`}>
            {ageCheck.eligible ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
            <span>
              {ageCheck.eligible
                ? 'You are eligible for verification.'
                : 'Sorry, you are not eligible. Age must be between 18 and 40 years.'}
            </span>
          </div>
        </div>

        {submitError && (
          <div className="idv-error-banner" role="alert">
            <AlertCircle size={18} />
            <span>{submitError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="idv-doc-type">Government ID Document Type</label>
            <select
              id="idv-doc-type"
              value={documentType}
              onChange={(e) => {
                setDocumentType(e.target.value);
                setBackError('');
              }}
            >
              {SUPPORTED_DOCUMENTS.map((doc) => (
                <option key={doc.value} value={doc.value}>
                  {doc.label}
                </option>
              ))}
            </select>
            <p className="idv-helper-note">
              Only document types accepted by the configured verification provider are listed.
            </p>
          </div>

          <div className="idv-uploads-grid">
            {/* Front Side */}
            <div className="form-group">
              <label>Upload Front Side *</label>
              <div className="idv-upload-box">
                {frontFile ? (
                  <div className="idv-file-preview">
                    {frontPreview === 'PDF' ? (
                      <div className="idv-pdf-badge">
                        <FileText size={24} />
                        <span>PDF Document</span>
                      </div>
                    ) : (
                      <img src={frontPreview} alt="Front ID preview" className="idv-preview-img" />
                    )}
                    <div className="idv-file-meta">
                      <strong>{frontFile.name}</strong>
                      <button
                        type="button"
                        className="idv-remove-btn"
                        onClick={() => handleRemoveFile('front')}
                      >
                        <X size={14} /> Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label htmlFor="idv-front-input" className="idv-dropzone">
                    <Upload size={20} />
                    <span>Upload Front Side (JPG, PNG, PDF • Max 5MB)</span>
                  </label>
                )}
                <input
                  ref={frontInputRef}
                  id="idv-front-input"
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  className="idv-hidden-input"
                  onChange={(e) => handleFileSelect('front', e)}
                />
              </div>
              {frontError && <p className="idv-field-error">{frontError}</p>}
            </div>

            {/* Back Side */}
            <div className="form-group">
              <label>
                Upload Back Side {selectedDocConfig.requiresBack ? '*' : '(Optional for Passport)'}
              </label>
              <div className="idv-upload-box">
                {backFile ? (
                  <div className="idv-file-preview">
                    {backPreview === 'PDF' ? (
                      <div className="idv-pdf-badge">
                        <FileText size={24} />
                        <span>PDF Document</span>
                      </div>
                    ) : (
                      <img src={backPreview} alt="Back ID preview" className="idv-preview-img" />
                    )}
                    <div className="idv-file-meta">
                      <strong>{backFile.name}</strong>
                      <button
                        type="button"
                        className="idv-remove-btn"
                        onClick={() => handleRemoveFile('back')}
                      >
                        <X size={14} /> Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label htmlFor="idv-back-input" className="idv-dropzone">
                    <Upload size={20} />
                    <span>Upload Back Side (JPG, PNG, PDF • Max 5MB)</span>
                  </label>
                )}
                <input
                  ref={backInputRef}
                  id="idv-back-input"
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  className="idv-hidden-input"
                  onChange={(e) => handleFileSelect('back', e)}
                />
              </div>
              {backError && <p className="idv-field-error">{backError}</p>}
            </div>
          </div>

          {!isVerificationBackendConfigured() && (
            <div className="form-group">
              <label htmlFor="idv-demo-outcome">DEMO Simulated Document Review Outcome</label>
              <select
                id="idv-demo-outcome"
                value={demoOutcome}
                onChange={(e) => setDemoOutcome(e.target.value)}
              >
                <option value={VERIFICATION_STATUSES.VERIFIED}>
                  DEMO: Verified (Proceed to Face)
                </option>
                <option value={VERIFICATION_STATUSES.PENDING}>DEMO: Pending Review</option>
                <option value={VERIFICATION_STATUSES.REJECTED}>DEMO: Rejected Document</option>
              </select>
            </div>
          )}

          <div className="idv-security-note">
            <Lock size={16} />
            <span>
              Your identity information is handled securely and used only for verification purposes.
            </span>
          </div>

          <button
            type="submit"
            className="btn btn-primary idv-submit-btn"
            disabled={!ageCheck.eligible || isSubmitting}
          >
            <ShieldCheck size={18} />
            <span>{isSubmitting ? 'Submitting...' : 'Submit Identity Details'}</span>
            <ArrowRight size={17} />
          </button>
        </form>
      </div>
    </section>
  );
}

export default IdentityVerificationPage;
