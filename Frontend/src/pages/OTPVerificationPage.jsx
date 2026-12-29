import { isApiEnabled } from '../services/apiClient';
import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Phone,
  Smartphone,
  Send,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  ArrowRight,
  Info,
} from 'lucide-react';
import {
  MAX_OTP_ATTEMPTS,
  isBackendConfigured,
  maskEmail,
  maskMobile,
  getPendingRegistration,
  getStoredOtpState,
  sendOtp,
  approveMobileByCall,
  verifyOtp,
  completeRegistration,
} from '../services/otpService';
import './AuthPages.css';
import './OTPVerification.css';

function formatTimer(seconds) {
  const safe = Math.max(0, seconds);
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function getRemainingSeconds(targetTimestamp, nowMs) {
  if (!targetTimestamp || targetTimestamp <= nowMs) return 0;
  return Math.ceil((targetTimestamp - nowMs) / 1000);
}

function OtpChannelCard({
  channel,
  title,
  icon: Icon,
  maskedTarget,
  targetValue,
  channelState,
  nowMs,
  onStateUpdate,
}) {
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [sendMessage, setSendMessage] = useState('');
  const [verifyMessage, setVerifyMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [needsCall, setNeedsCall] = useState(false);
  const [isCalling, setIsCalling] = useState(false);
  const [callCode, setCallCode] = useState('');

  const inputRefs = useRef([]);

  const expiryRemaining = getRemainingSeconds(channelState.expiresAt, nowMs);
  const cooldownRemaining = getRemainingSeconds(channelState.cooldownUntil, nowMs);
  const isExpired = channelState.sent && !channelState.verified && expiryRemaining === 0;
  const attemptsRemaining = Math.max(0, MAX_OTP_ATTEMPTS - channelState.attemptsUsed);
  const otpString = digits.join('');

  const handleDigitChange = (index, value) => {
    const numeric = value.replace(/\D/g, '');
    if (!numeric) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    // Handle single digit or multi-character input
    const next = [...digits];
    if (numeric.length === 1) {
      next[index] = numeric;
      setDigits(next);
      if (index < 5 && inputRefs.current[index + 1]) {
        inputRefs.current[index + 1].focus();
      }
    } else {
      const chars = numeric.slice(0, 6 - index).split('');
      chars.forEach((ch, offset) => {
        next[index + offset] = ch;
      });
      setDigits(next);
      const focusIdx = Math.min(5, index + chars.length);
      if (inputRefs.current[focusIdx]) {
        inputRefs.current[focusIdx].focus();
      }
    }
    setErrorMessage('');
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((ch, idx) => {
      next[idx] = ch;
    });
    setDigits(next);
    setErrorMessage('');
    const focusIdx = Math.min(5, pasted.length - 1);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleSendOtp = async () => {
    setIsSending(true);
    setErrorMessage('');
    setVerifyMessage('');
    try {
      const result = await sendOtp(channel, targetValue);
      onStateUpdate(channel, result.state);
      setDigits(['', '', '', '', '', '']);
      setSendMessage(result.message);
      setNeedsCall(false);
      setCallCode('');
      setTimeout(() => inputRefs.current[0]?.focus(), 50);
    } catch (err) {
      setErrorMessage(err.message || `Failed to send ${channel} OTP.`);
      if (err.approveByCall) setNeedsCall(true);
    } finally {
      setIsSending(false);
    }
  };

  const handleApprovalCall = async () => {
    setIsCalling(true);
    setErrorMessage('');
    setCallCode('');
    try {
      const result = await approveMobileByCall(targetValue);
      if (result.alreadyApproved) {
        setNeedsCall(false);
        setSendMessage('This number is already approved. Choose Send Mobile OTP again.');
      } else setCallCode(result.code);
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsCalling(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setVerifyMessage('');

    if (!channelState.sent) {
      setErrorMessage('Please request an OTP first.');
      return;
    }

    if (channelState.locked) {
      setErrorMessage('Maximum OTP attempts reached. Please request a new OTP.');
      return;
    }

    if (isExpired) {
      setErrorMessage('OTP has expired. Please request a new OTP.');
      return;
    }

    if (otpString.length !== 6) {
      setErrorMessage('Please enter the complete 6-digit OTP.');
      return;
    }

    setIsVerifying(true);
    try {
      const result = await verifyOtp(channel, targetValue, otpString);
      onStateUpdate(channel, result.state);
      setVerifyMessage(result.message);
      setSendMessage('');
      setErrorMessage('');
    } catch (err) {
      onStateUpdate(channel, getStoredOtpState()[channel]);
      setErrorMessage(err.message || 'Invalid OTP. Please enter the correct OTP.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className={`otp-channel-card ${channelState.verified ? 'is-verified' : ''}`}>
      <div className="otp-card-header">
        <div className="otp-card-title-group">
          <div className="otp-channel-icon">
            <Icon size={20} />
          </div>
          <div>
            <h2>{title}</h2>
            <p className="otp-masked-target">{maskedTarget}</p>
          </div>
        </div>

        {channelState.verified ? (
          <span className="otp-status-badge verified">
            <CheckCircle2 size={15} />
            Verified
          </span>
        ) : (
          <span className="otp-status-badge pending">Pending</span>
        )}
      </div>

      {!channelState.verified && (
        <>
          <div className="otp-send-row">
            <button
              type="button"
              className="btn btn-navy otp-send-btn"
              onClick={handleSendOtp}
              disabled={isSending || cooldownRemaining > 0}
            >
              {channelState.sent ? <RefreshCw size={16} /> : <Send size={16} />}
              <span>
                {isSending
                  ? 'Sending...'
                  : cooldownRemaining > 0
                    ? `${channelState.sent ? 'Resend' : 'Send'} in ${cooldownRemaining}s`
                    : channelState.sent
                      ? `Resend ${channel === 'email' ? 'Email' : 'Mobile'} OTP`
                      : `Send ${channel === 'email' ? 'Email' : 'Mobile'} OTP`}
              </span>
            </button>

            {channelState.sent && (
              <div className={`otp-timer ${isExpired ? 'expired' : ''}`}>
                <Clock size={15} />
                <span>
                  {isExpired
                    ? 'OTP expired (00:00)'
                    : `OTP expires in: ${formatTimer(expiryRemaining)}`}
                </span>
              </div>
            )}
          </div>

          {sendMessage && (
            <p className="otp-info-msg" role="status">
              {sendMessage}
            </p>
          )}

          {!isBackendConfigured() && channelState.sent && channelState.devPreviewCode && (
            <div className="otp-dev-preview">
              <Info size={15} />
              <span>
                <strong>Dev Test OTP:</strong> <code>{channelState.devPreviewCode}</code> (shown
                only because no live email/SMS provider is configured)
              </span>
            </div>
          )}

          {needsCall && (
            <div className="otp-approval">
              {callCode ? (
                <div role="status">
                  <p>
                    <strong>Answer the call from Twilio</strong> on {maskedTarget} and type this
                    code on the phone keypad:
                  </p>
                  <p className="otp-approval-code">{callCode}</p>
                  <p>When the call confirms it, choose Send Mobile OTP again.</p>
                </div>
              ) : (
                <p>New numbers need one approval call before they can receive SMS codes.</p>
              )}
              <button
                type="button"
                className="btn btn-navy otp-send-btn"
                onClick={handleApprovalCall}
                disabled={isCalling}
              >
                <Phone size={16} />
                <span>
                  {isCalling ? 'Calling...' : callCode ? 'Call me again' : 'Approve by phone call'}
                </span>
              </button>
            </div>
          )}

          <form onSubmit={handleVerifyOtp}>
            <label className="otp-input-label">Enter 6-Digit OTP</label>
            <div className="otp-boxes-row" onPaste={handlePaste}>
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  aria-label={`${title} digit ${idx + 1}`}
                  className={`otp-digit-box ${errorMessage ? 'has-error' : ''}`}
                  value={digit}
                  disabled={!channelState.sent || channelState.locked || isExpired}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                />
              ))}
            </div>

            {channelState.sent && !channelState.locked && (
              <p className="otp-attempts-text">
                {attemptsRemaining} {attemptsRemaining === 1 ? 'attempt' : 'attempts'} remaining.
              </p>
            )}

            {errorMessage && (
              <div className="otp-error-msg" role="alert">
                <AlertCircle size={15} />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary otp-verify-btn"
              disabled={
                isVerifying ||
                !channelState.sent ||
                channelState.locked ||
                isExpired ||
                otpString.length !== 6
              }
            >
              <ShieldCheck size={17} />
              <span>
                {isVerifying
                  ? 'Verifying...'
                  : `Verify ${channel === 'email' ? 'Email' : 'Mobile'} OTP`}
              </span>
            </button>
          </form>
        </>
      )}

      {channelState.verified && (
        <div className="otp-verified-banner" role="status">
          <CheckCircle2 size={18} />
          <span>
            {verifyMessage ||
              (channel === 'email'
                ? 'Email verified successfully!'
                : 'Mobile number verified successfully!')}
          </span>
        </div>
      )}
    </div>
  );
}

function OTPVerificationPage() {
  const navigate = useNavigate();
  const [pendingReg] = useState(() => getPendingRegistration());
  const [otpState, setOtpState] = useState(() => getStoredOtpState());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [finalSuccess, setFinalSuccess] = useState('');
  const [finalError, setFinalError] = useState('');
  const [isCompleting, setIsCompleting] = useState(false);

  useEffect(() => {
    if (!pendingReg) {
      navigate('/register', { replace: true });
    }
  }, [pendingReg, navigate]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  if (!pendingReg) {
    return null;
  }

  const handleChannelStateUpdate = (channel, nextChannelState) => {
    setOtpState((prev) => ({
      ...prev,
      [channel]: nextChannelState,
    }));
    setFinalError('');
  };

  const bothVerified = Boolean(otpState.email.verified && otpState.mobile.verified);

  const handleContinue = async () => {
    setFinalError('');
    setFinalSuccess('');

    const latestState = getStoredOtpState();
    if (!latestState.email.verified || !latestState.mobile.verified) {
      setFinalError('Please complete both email and mobile OTP verifications first.');
      return;
    }

    setIsCompleting(true);
    try {
      await completeRegistration();
      setFinalSuccess('Your email and mobile number have been verified successfully!');
      setTimeout(() => {
        navigate(isApiEnabled() ? '/login' : '/identity-verification', { replace: true });
      }, 600);
    } catch (err) {
      setFinalError(err.message || 'Unable to complete verification.');
    } finally {
      setIsCompleting(false);
    }
  };

  return (
    <section className="auth-section otp-section">
      <div className="auth-card otp-page-card">
        <div className="auth-header otp-header">
          <Link to="/" className="otp-brand-lockup" aria-label="Cozykin Stays Home">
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

          <span className="section-badge">Two-Step Verification</span>
          <h1>Verify Your Account</h1>
          <p>
            To keep your Cozykin Stays account secure, please verify your email address and mobile
            number using the OTP sent to you.
          </p>
        </div>

        {!isBackendConfigured() && (
          <div className="otp-dev-mode-banner">
            <Info size={17} />
            <span>
              <strong>Development Testing Mode:</strong> No live Nodemailer or SMS gateway is
              configured yet. Generated OTPs are simulated locally for testing.
            </span>
          </div>
        )}

        <div className="otp-channels-grid">
          <OtpChannelCard
            channel="email"
            title="Email OTP Verification"
            icon={Mail}
            maskedTarget={maskEmail(pendingReg.email)}
            targetValue={pendingReg.email}
            channelState={otpState.email}
            nowMs={nowMs}
            onStateUpdate={handleChannelStateUpdate}
          />

          <OtpChannelCard
            channel="mobile"
            title="Mobile OTP Verification"
            icon={Smartphone}
            maskedTarget={maskMobile(pendingReg.mobile)}
            targetValue={pendingReg.mobile}
            channelState={otpState.mobile}
            nowMs={nowMs}
            onStateUpdate={handleChannelStateUpdate}
          />
        </div>

        {finalSuccess && (
          <div className="contact-success otp-final-success" role="status">
            <CheckCircle2 size={18} />
            <span>{finalSuccess}</span>
          </div>
        )}

        {finalError && (
          <div className="otp-final-error" role="alert">
            <AlertCircle size={18} />
            <span>{finalError}</span>
          </div>
        )}

        <div className="otp-continue-wrap">
          <button
            type="button"
            className="btn btn-primary otp-continue-btn"
            disabled={!bothVerified || isCompleting}
            onClick={handleContinue}
          >
            <span>{isCompleting ? 'Completing...' : 'Continue'}</span>
            <ArrowRight size={18} />
          </button>
          {!bothVerified && (
            <p className="otp-continue-hint">
              Complete both Email and Mobile OTP verification to continue.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default OTPVerificationPage;
