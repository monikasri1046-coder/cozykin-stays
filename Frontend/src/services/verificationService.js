import { calculateExactAge, isEligibleAge } from './ageEligibility';
// Identity & Face Verification Service for Cozykin Stays
// Supports DEMO MODE (clearly labelled simulated verification) when VITE_API_URL is unset,
// and backend REST API integration when VITE_API_URL is configured.


import { getCompletedRegistration, getPendingRegistration } from './otpService';
import { getStoredSession } from './authService';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';
const VERIFICATION_STATE_KEY = 'cozykin_verification_state';
const ADMIN_VERIFICATIONS_KEY = 'cozykin_admin_verifications';

export const MAX_FACE_RETRIES = 3;

export const SUPPORTED_DOCUMENTS = [
  { value: 'Aadhaar Card', label: 'Aadhaar Card', requiresBack: true },
  { value: 'Passport', label: 'Passport', requiresBack: false },
  { value: 'Driving Licence', label: 'Driving Licence', requiresBack: true },
  { value: 'Voter ID', label: 'Voter ID', requiresBack: true },
];

export const VERIFICATION_STATUSES = {
  NOT_STARTED: 'Not Started',
  PENDING: 'Pending',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
  MANUAL_REVIEW: 'Manual Review Required',
};

export function isVerificationBackendConfigured() {
  return Boolean(API_BASE_URL);
}

export function getVerificationUserContext() {
  const completed = getCompletedRegistration();
  if (completed) {
    return {
      userId: 'USR-NEW-001',
      fullName: completed.fullName,
      dob: completed.dob || '2003-05-15',
      email: completed.email,
      mobile: completed.mobile,
      otpVerified: true,
    };
  }

  const pending = getPendingRegistration();
  if (pending) {
    return {
      userId: 'USR-PENDING-001',
      fullName: pending.fullName,
      dob: pending.dob,
      email: pending.email,
      mobile: pending.mobile,
      otpVerified: false,
    };
  }

  const session = getStoredSession();
  if (session?.user) {
    return {
      userId: session.user.id || 'USR-101',
      fullName: session.user.name,
      dob: session.user.dob || '2002-08-20',
      email: session.user.email,
      mobile: session.user.mobile,
      otpVerified: true,
    };
  }

  return null;
}

function createInitialVerificationState(userCtx) {
  return {
    userId: userCtx?.userId || 'USR-NEW-001',
    userName: userCtx?.fullName || 'Cozykin Member',
    email: userCtx?.email || '',
    mobile: userCtx?.mobile || '',
    dob: userCtx?.dob || '',
    identity: {
      status: VERIFICATION_STATUSES.NOT_STARTED,
      documentType: '',
      frontFileName: '',
      backFileName: '',
      providerReference: '',
      rejectionReason: '',
      submittedAt: null,
      reviewedAt: null,
    },
    face: {
      status: VERIFICATION_STATUSES.NOT_STARTED,
      livenessStatus: 'Liveness Check Pending',
      faceMatchStatus: 'Face Match Pending',
      providerReference: '',
      retryCount: 0,
      rejectionReason: '',
      manualReviewNotes: '',
      submittedAt: null,
      reviewedAt: null,
    },
    overallStatus: VERIFICATION_STATUSES.NOT_STARTED,
    history: [],
    updatedAt: new Date().toISOString(),
  };
}

export function computeOverallStatus(identityStatus, faceStatus) {
  if (
    identityStatus === VERIFICATION_STATUSES.MANUAL_REVIEW ||
    faceStatus === VERIFICATION_STATUSES.MANUAL_REVIEW
  ) {
    return VERIFICATION_STATUSES.MANUAL_REVIEW;
  }
  if (
    identityStatus === VERIFICATION_STATUSES.REJECTED ||
    faceStatus === VERIFICATION_STATUSES.REJECTED
  ) {
    return VERIFICATION_STATUSES.REJECTED;
  }
  if (
    identityStatus === VERIFICATION_STATUSES.VERIFIED &&
    faceStatus === VERIFICATION_STATUSES.VERIFIED
  ) {
    return VERIFICATION_STATUSES.VERIFIED;
  }
  if (
    identityStatus === VERIFICATION_STATUSES.NOT_STARTED &&
    faceStatus === VERIFICATION_STATUSES.NOT_STARTED
  ) {
    return VERIFICATION_STATUSES.NOT_STARTED;
  }
  return VERIFICATION_STATUSES.PENDING;
}

export function getVerificationState() {
  const userCtx = getVerificationUserContext();
  try {
    const raw = sessionStorage.getItem(VERIFICATION_STATE_KEY);
    if (!raw) {
      return createInitialVerificationState(userCtx);
    }
    const parsed = JSON.parse(raw);
    return {
      ...createInitialVerificationState(userCtx),
      ...parsed,
    };
  } catch {
    return createInitialVerificationState(userCtx);
  }
}

function saveVerificationState(state) {
  const nextState = {
    ...state,
    overallStatus: computeOverallStatus(state.identity.status, state.face.status),
    updatedAt: new Date().toISOString(),
  };
  sessionStorage.setItem(VERIFICATION_STATE_KEY, JSON.stringify(nextState));
  syncWithAdminQueue(nextState);
  return nextState;
}

function getDefaultAdminSeedRecords() {
  return [
    {
      id: 'VER-1001',
      userId: 'USR-104',
      userName: 'Rohan Verma',
      documentType: 'Aadhaar Card',
      identityStatus: VERIFICATION_STATUSES.VERIFIED,
      faceStatus: VERIFICATION_STATUSES.MANUAL_REVIEW,
      overallStatus: VERIFICATION_STATUSES.MANUAL_REVIEW,
      submittedAt: '2026-12-04T14:20:00.000Z',
      manualReviewNotes: 'Glasses caused glare during selfie capture.',
      rejectionReason: '',
      history: [
        {
          date: '2026-12-04T14:15:00.000Z',
          type: 'Identity Verification',
          status: VERIFICATION_STATUSES.VERIFIED,
          note: 'DEMO – Simulated document review passed.',
        },
        {
          date: '2026-12-04T14:20:00.000Z',
          type: 'Manual Review',
          status: VERIFICATION_STATUSES.MANUAL_REVIEW,
          note: 'User requested manual review.',
        },
      ],
    },
    {
      id: 'VER-1002',
      userId: 'USR-108',
      userName: 'Ananya Iyer',
      documentType: 'Passport',
      identityStatus: VERIFICATION_STATUSES.VERIFIED,
      faceStatus: VERIFICATION_STATUSES.VERIFIED,
      overallStatus: VERIFICATION_STATUSES.VERIFIED,
      submittedAt: '2026-12-03T11:05:00.000Z',
      manualReviewNotes: '',
      rejectionReason: '',
      history: [
        {
          date: '2026-12-03T11:05:00.000Z',
          type: 'Verification Completed',
          status: VERIFICATION_STATUSES.VERIFIED,
          note: 'Both identity and face checks passed.',
        },
      ],
    },
  ];
}

export function getAdminVerificationRecords() {
  try {
    const raw = localStorage.getItem(ADMIN_VERIFICATIONS_KEY);
    if (!raw) {
      const seed = getDefaultAdminSeedRecords();
      localStorage.setItem(ADMIN_VERIFICATIONS_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw);
  } catch {
    return getDefaultAdminSeedRecords();
  }
}

function syncWithAdminQueue(userVerificationState) {
  if (userVerificationState.overallStatus === VERIFICATION_STATUSES.NOT_STARTED) {
    return;
  }
  const records = getAdminVerificationRecords();
  const existingIdx = records.findIndex((r) => r.userId === userVerificationState.userId);
  const record = {
    id: existingIdx >= 0 ? records[existingIdx].id : `VER-${Date.now().toString().slice(-4)}`,
    userId: userVerificationState.userId,
    userName: userVerificationState.userName,
    documentType: userVerificationState.identity.documentType || 'Not Submitted',
    identityStatus: userVerificationState.identity.status,
    faceStatus: userVerificationState.face.status,
    overallStatus: userVerificationState.overallStatus,
    submittedAt:
      userVerificationState.face.submittedAt ||
      userVerificationState.identity.submittedAt ||
      new Date().toISOString(),
    manualReviewNotes: userVerificationState.face.manualReviewNotes || '',
    rejectionReason:
      userVerificationState.face.rejectionReason ||
      userVerificationState.identity.rejectionReason ||
      '',
    history: userVerificationState.history || [],
  };

  if (existingIdx >= 0) {
    records[existingIdx] = record;
  } else {
    records.unshift(record);
  }
  localStorage.setItem(ADMIN_VERIFICATIONS_KEY, JSON.stringify(records));
}

export function checkAgeEligibilityFromDob(dob) {
  const result = calculateExactAge(dob);
  if (!result.valid) {
    return { eligible: false, age: null };
  }
  return {
    eligible: isEligibleAge(result.age),
    age: result.age,
  };
}

export async function submitIdentityVerification({
  documentType,
  frontFileName,
  backFileName,
  demoOutcome = VERIFICATION_STATUSES.VERIFIED,
}) {
  const userCtx = getVerificationUserContext();
  if (!userCtx) {
    throw new Error('No authenticated or registered user context found.');
  }

  const ageCheck = checkAgeEligibilityFromDob(userCtx.dob);
  if (!ageCheck.eligible) {
    throw new Error('Sorry, you are not eligible. Age must be between 18 and 40 years.');
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/verification/identity/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ documentType, frontFileName, backFileName }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Identity verification submission failed.');
    }
    return data;
  }

  // DEMO MODE simulated identity review
  const current = getVerificationState();
  const nowIso = new Date().toISOString();
  const rejectionReason =
    demoOutcome === VERIFICATION_STATUSES.REJECTED
      ? 'DEMO: Document image could not be verified. Please upload a clearer document.'
      : '';

  const next = {
    ...current,
    userId: userCtx.userId,
    userName: userCtx.fullName,
    email: userCtx.email,
    mobile: userCtx.mobile,
    dob: userCtx.dob,
    identity: {
      status: demoOutcome,
      documentType,
      frontFileName,
      backFileName: backFileName || '',
      providerReference: `DEMO-ID-${Date.now().toString().slice(-6)}`,
      rejectionReason,
      submittedAt: nowIso,
      reviewedAt: demoOutcome === VERIFICATION_STATUSES.PENDING ? null : nowIso,
    },
    history: [
      {
        date: nowIso,
        type: 'Identity Verification',
        status: demoOutcome,
        note: `DEMO – Simulated review for ${documentType}.`,
      },
      ...current.history,
    ],
  };

  return saveVerificationState(next);
}

export async function submitFaceVerification({
  consentGiven,
  selfieConfirmed,
  demoOutcome = 'verified',
}) {
  if (!consentGiven) {
    throw new Error('Camera consent is required before submitting face verification.');
  }
  if (!selfieConfirmed) {
    throw new Error('Please capture and confirm your live selfie first.');
  }

  const current = getVerificationState();
  if (
    current.identity.status === VERIFICATION_STATUSES.NOT_STARTED ||
    current.identity.status === VERIFICATION_STATUSES.REJECTED
  ) {
    throw new Error('Please complete Identity Verification before Face Verification.');
  }

  if (current.face.status === VERIFICATION_STATUSES.MANUAL_REVIEW) {
    throw new Error(
      'Your verification is currently under manual review and cannot be resubmitted until reviewed.'
    );
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/verification/face/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ consentGiven, selfieConfirmed }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Face verification submission failed.');
    }
    return data;
  }

  // DEMO MODE simulated liveness & face matching
  const nowIso = new Date().toISOString();
  let livenessStatus = 'Liveness Check Successful';
  let faceMatchStatus = 'Face Match Successful';
  let faceStatus = VERIFICATION_STATUSES.VERIFIED;
  let rejectionReason = '';

  if (demoOutcome === 'liveness_failed') {
    livenessStatus = 'Liveness Check Failed';
    faceMatchStatus = 'Face Match Pending';
    faceStatus = VERIFICATION_STATUSES.REJECTED;
    rejectionReason = 'DEMO: Simulated liveness check failed. Please retry in good lighting.';
  } else if (demoOutcome === 'match_failed') {
    livenessStatus = 'Liveness Check Successful';
    faceMatchStatus = 'Face Match Failed';
    faceStatus = VERIFICATION_STATUSES.REJECTED;
    rejectionReason = 'DEMO: Simulated face match did not meet confidence threshold.';
  } else if (demoOutcome === 'manual_review') {
    livenessStatus = 'Liveness Check Successful';
    faceMatchStatus = 'Face Match Pending';
    faceStatus = VERIFICATION_STATUSES.MANUAL_REVIEW;
  }

  const next = {
    ...current,
    face: {
      ...current.face,
      status: faceStatus,
      livenessStatus,
      faceMatchStatus,
      providerReference: `DEMO-FACE-${Date.now().toString().slice(-6)}`,
      rejectionReason,
      submittedAt: nowIso,
      reviewedAt: faceStatus === VERIFICATION_STATUSES.VERIFIED ? nowIso : null,
    },
    history: [
      {
        date: nowIso,
        type: 'Face Verification',
        status: faceStatus,
        note: `DEMO – ${livenessStatus} | ${faceMatchStatus}`,
      },
      ...current.history,
    ],
  };

  return saveVerificationState(next);
}

export async function retryFaceVerification() {
  const current = getVerificationState();
  if (current.face.status === VERIFICATION_STATUSES.MANUAL_REVIEW) {
    throw new Error('Cannot retry while request is under manual review.');
  }
  if (current.face.retryCount >= MAX_FACE_RETRIES) {
    throw new Error('Maximum retry attempts reached. Please request manual review.');
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/verification/face/retry`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Unable to start retry.');
    }
  }

  const nowIso = new Date().toISOString();
  const next = {
    ...current,
    face: {
      ...current.face,
      status: VERIFICATION_STATUSES.PENDING,
      livenessStatus: 'Liveness Check Pending',
      faceMatchStatus: 'Face Match Pending',
      retryCount: current.face.retryCount + 1,
      rejectionReason: '',
    },
    history: [
      {
        date: nowIso,
        type: 'Retry Initiated',
        status: VERIFICATION_STATUSES.PENDING,
        note: `Retry attempt #${current.face.retryCount + 1} started; previous attempt superseded.`,
      },
      ...current.history,
    ],
  };

  return saveVerificationState(next);
}

export async function requestManualReview(explanation = '') {
  const current = getVerificationState();

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/verification/face/manual-review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ explanation }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Unable to submit manual review request.');
    }
  }

  const nowIso = new Date().toISOString();
  const next = {
    ...current,
    face: {
      ...current.face,
      status: VERIFICATION_STATUSES.MANUAL_REVIEW,
      manualReviewNotes: explanation.trim(),
      rejectionReason: '',
    },
    history: [
      {
        date: nowIso,
        type: 'Manual Review Requested',
        status: VERIFICATION_STATUSES.MANUAL_REVIEW,
        note: explanation.trim()
          ? `User note: ${explanation.trim()}`
          : 'User requested manual review.',
      },
      ...current.history,
    ],
  };

  return saveVerificationState(next);
}

export async function adminReviewDecision(recordId, decision, notes = '') {
  const records = getAdminVerificationRecords();
  const idx = records.findIndex((r) => r.id === recordId);
  if (idx < 0) {
    throw new Error('Verification record not found.');
  }

  const nowIso = new Date().toISOString();
  const isApprove = decision === 'approve';
  const nextStatus = isApprove ? VERIFICATION_STATUSES.VERIFIED : VERIFICATION_STATUSES.REJECTED;

  const updatedRecord = {
    ...records[idx],
    identityStatus: isApprove ? VERIFICATION_STATUSES.VERIFIED : records[idx].identityStatus,
    faceStatus: nextStatus,
    overallStatus: nextStatus,
    rejectionReason: isApprove ? '' : notes.trim() || 'Rejected by administrator.',
    history: [
      {
        date: nowIso,
        type: 'Admin Review Decision',
        status: nextStatus,
        note: isApprove
          ? `Approved by Admin${notes.trim() ? `: ${notes.trim()}` : '.'}`
          : `Rejected by Admin: ${notes.trim() || 'Verification did not meet requirements.'}`,
      },
      ...(records[idx].history || []),
    ],
  };

  records[idx] = updatedRecord;
  localStorage.setItem(ADMIN_VERIFICATIONS_KEY, JSON.stringify(records));

  // If this matches the current browser session's verification state, update it too
  const currentSessionState = getVerificationState();
  if (currentSessionState.userId === updatedRecord.userId) {
    const synced = {
      ...currentSessionState,
      identity: {
        ...currentSessionState.identity,
        status: updatedRecord.identityStatus,
      },
      face: {
        ...currentSessionState.face,
        status: updatedRecord.faceStatus,
        rejectionReason: updatedRecord.rejectionReason,
        reviewedAt: nowIso,
      },
      overallStatus: updatedRecord.overallStatus,
      history: updatedRecord.history,
    };
    sessionStorage.setItem(VERIFICATION_STATE_KEY, JSON.stringify(synced));
  }

  return records;
}
