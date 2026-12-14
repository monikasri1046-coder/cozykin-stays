// Module 18: Emergency Leave Request & Urgent Replacement Search Service
// Completely independent from Module 17 (Normal Leave Request).
// Persists emergency requests, history, roommate responses, and notifications in localStorage
// with VITE_API_URL REST API hooks ready for MySQL backend integration.

import { getActiveOccupantsForRoom, checkOutUserFromRoom } from './checkinService';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';
const EMERGENCY_REQUESTS_KEY = 'cozykin_emergency_leave_requests_v1';
const NOTIFICATIONS_KEY = 'cozykin_notifications_v1';

export const EMERGENCY_REASONS = [
  'Medical Emergency',
  'Family Emergency',
  'Personal Emergency',
  'Work or Education Emergency',
  'Other',
];

export const EMERGENCY_STATUS = {
  PENDING_REVIEW: 'Pending Emergency Admin Review',
  MORE_INFO: 'More Information Requested',
  APPROVED: 'Emergency Leave Approved',
  REJECTED: 'Emergency Leave Rejected',
  AWAITING_ROOMMATE: 'Awaiting Roommate Response',
  REPLACEMENT_REQUIRED: 'Replacement Required',
  REPLACEMENT_NOT_REQUIRED: 'Replacement Not Required',
  URGENT_SEARCHING: 'Urgent Replacement Searching',
  MATCH_FOUND: 'Urgent Replacement Match Found',
  AWAITING_BOOKING: 'Awaiting Replacement Booking',
  AWAITING_CHECKIN: 'Awaiting Replacement Check-in',
  AWAITING_CHECKOUT: 'Awaiting Check-out',
  COMPLETED: 'Emergency Leave Completed',
  NO_REPLACEMENT_FOUND: 'No Replacement Found',
};

export const ALLOWED_DOC_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
export const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5 MB

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function pushNotification({ targetRole, targetUserId = null, title, message }) {
  const list = readJson(NOTIFICATIONS_KEY, []);
  const item = {
    id: `NTF-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
    targetRole, // 'admin' | 'user' | 'roommate'
    targetUserId,
    title,
    message,
    createdAt: new Date().toISOString(),
    read: false,
  };
  localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify([item, ...list].slice(0, 60)));
  return item;
}

export function getNotificationsForUser(userId) {
  const list = readJson(NOTIFICATIONS_KEY, []);
  return list.filter(
    (n) =>
      n.targetRole === 'user' &&
      (!n.targetUserId || String(n.targetUserId) === String(userId || 'usr-101'))
  );
}

export function getNotificationsForAdmin() {
  const list = readJson(NOTIFICATIONS_KEY, []);
  return list.filter((n) => n.targetRole === 'admin');
}

export function getUserEmergencyRequests(userId) {
  const list = readJson(EMERGENCY_REQUESTS_KEY, []);
  if (!userId) return list;
  return list.filter((r) => String(r.userId) === String(userId));
}

export function getAllEmergencyRequestsForAdmin() {
  return readJson(EMERGENCY_REQUESTS_KEY, []);
}

export async function submitEmergencyLeaveRequest({
  userId,
  userName,
  bookingId,
  roomId,
  roomNumber,
  allocatedBed,
  emergencyReason,
  expectedLeavingDate,
  supportingDoc = null, // { name, type, dataUrl }
  additionalDetails = '',
}) {
  if (!bookingId || !roomId) {
    throw new Error(
      'Only users with an active checked-in room can submit an emergency leave request.'
    );
  }
  if (!emergencyReason) {
    throw new Error('Please select an Emergency Reason.');
  }
  if (!expectedLeavingDate) {
    throw new Error('Please select an Expected Leaving Date.');
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/emergency-leave`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        bookingId,
        roomId,
        roomNumber,
        allocatedBed,
        emergencyReason,
        expectedLeavingDate,
        supportingDoc,
        additionalDetails,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Unable to submit emergency leave request.');
    }
    return data;
  }

  const all = readJson(EMERGENCY_REQUESTS_KEY, []);
  const duplicate = all.find(
    (r) =>
      String(r.userId) === String(userId || 'usr-101') &&
      String(r.roomId) === String(roomId) &&
      r.status !== EMERGENCY_STATUS.REJECTED &&
      r.status !== EMERGENCY_STATUS.COMPLETED
  );
  if (duplicate) {
    throw new Error('An active emergency leave request already exists for this room.');
  }

  const nowIso = new Date().toISOString();
  const newReq = {
    emergencyRequestId: `EMR-${Date.now().toString().slice(-5)}`,
    userId: userId || 'usr-101',
    userName: userName || 'Cozykin Member',
    bookingId,
    roomId,
    roomNumber,
    allocatedBed: allocatedBed || 'Bed 1',
    emergencyReason,
    expectedLeavingDate,
    supportingDoc,
    additionalDetails: additionalDetails.trim(),
    status: EMERGENCY_STATUS.PENDING_REVIEW,
    adminId: null,
    adminName: '',
    adminDecision: 'Pending',
    adminComments: '',
    requestDate: nowIso,
    decisionDate: null,
    roommateResponses: [],
    replacementCandidateId: null,
    replacementCandidateName: '',
    checkOutDate: null,
    checkOutTime: null,
    history: [
      {
        date: nowIso,
        actor: userName || 'User',
        action: 'Submitted Emergency Leave Request',
        status: EMERGENCY_STATUS.PENDING_REVIEW,
        notes: `Reason: ${emergencyReason} • Leaving: ${expectedLeavingDate}`,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  localStorage.setItem(EMERGENCY_REQUESTS_KEY, JSON.stringify([newReq, ...all]));

  pushNotification({
    targetRole: 'admin',
    title: 'New Emergency Leave Request',
    message: `${newReq.userName} (${newReq.roomNumber}) submitted ${newReq.emergencyRequestId} (${emergencyReason}).`,
  });

  return getUserEmergencyRequests(userId);
}

export async function submitAdditionalEmergencyInfo({
  emergencyRequestId,
  userId,
  userName,
  additionalText,
  supportingDoc = null,
}) {
  if (!additionalText?.trim() && !supportingDoc) {
    throw new Error('Please provide an explanation or upload a supporting document.');
  }

  const all = readJson(EMERGENCY_REQUESTS_KEY, []);
  const idx = all.findIndex((r) => r.emergencyRequestId === emergencyRequestId);
  if (idx < 0) throw new Error('Emergency request not found.');

  const req = all[idx];
  const nowIso = new Date().toISOString();

  all[idx] = {
    ...req,
    additionalDetails: additionalText?.trim()
      ? `${req.additionalDetails ? `${req.additionalDetails}\n` : ''}[User Clarification]: ${additionalText.trim()}`
      : req.additionalDetails,
    supportingDoc: supportingDoc || req.supportingDoc,
    status: EMERGENCY_STATUS.PENDING_REVIEW,
    history: [
      {
        date: nowIso,
        actor: userName || 'User',
        action: 'Submitted Additional Information',
        status: EMERGENCY_STATUS.PENDING_REVIEW,
        notes: additionalText?.trim() || 'Uploaded updated supporting document.',
      },
      ...(req.history || []),
    ],
    updatedAt: nowIso,
  };

  localStorage.setItem(EMERGENCY_REQUESTS_KEY, JSON.stringify(all));

  pushNotification({
    targetRole: 'admin',
    title: 'Emergency Request Updated',
    message: `${req.userName} submitted requested details for ${req.emergencyRequestId}.`,
  });

  return getUserEmergencyRequests(userId);
}

export async function adminEmergencyDecision({
  emergencyRequestId,
  adminId,
  adminName,
  decision, // 'approve' | 'reject' | 'more_info'
  comments = '',
}) {
  const all = readJson(EMERGENCY_REQUESTS_KEY, []);
  const idx = all.findIndex((r) => r.emergencyRequestId === emergencyRequestId);
  if (idx < 0) throw new Error('Emergency request not found.');

  const req = all[idx];
  const nowIso = new Date().toISOString();

  if (decision === 'reject' && !comments.trim()) {
    throw new Error('Please enter a rejection reason.');
  }
  if (decision === 'more_info' && !comments.trim()) {
    throw new Error('Please specify what additional information is required.');
  }

  let nextStatus = EMERGENCY_STATUS.PENDING_REVIEW;
  let adminDecisionLabel = 'Pending';
  let actionLabel = '';

  if (decision === 'approve') {
    const activeOccupants = getActiveOccupantsForRoom(req.roomId);
    const remainingRoommates = activeOccupants.filter(
      (occ) => String(occ.userId) !== String(req.userId)
    );
    nextStatus =
      remainingRoommates.length > 0
        ? EMERGENCY_STATUS.AWAITING_ROOMMATE
        : EMERGENCY_STATUS.APPROVED;
    adminDecisionLabel = 'Approved';
    actionLabel = 'Approved Emergency Leave';

    pushNotification({
      targetRole: 'user',
      targetUserId: req.userId,
      title: 'Emergency Leave Approved',
      message: `Your emergency request ${req.emergencyRequestId} was approved. ${
        remainingRoommates.length > 0
          ? 'Remaining roommate(s) notified for replacement decision.'
          : 'You may proceed to scheduled check-out.'
      }`,
    });
  } else if (decision === 'reject') {
    nextStatus = EMERGENCY_STATUS.REJECTED;
    adminDecisionLabel = 'Rejected';
    actionLabel = 'Rejected Emergency Leave';

    pushNotification({
      targetRole: 'user',
      targetUserId: req.userId,
      title: 'Emergency Leave Rejected',
      message: `Your emergency request ${req.emergencyRequestId} was rejected: ${comments.trim()}`,
    });
  } else if (decision === 'more_info') {
    nextStatus = EMERGENCY_STATUS.MORE_INFO;
    adminDecisionLabel = 'More Info Requested';
    actionLabel = 'Requested More Information';

    pushNotification({
      targetRole: 'user',
      targetUserId: req.userId,
      title: 'More Information Requested',
      message: `Admin requested clarification for ${req.emergencyRequestId}: ${comments.trim()}`,
    });
  }

  all[idx] = {
    ...req,
    adminId: adminId || 'adm-201',
    adminName: adminName || 'Admin',
    adminDecision: adminDecisionLabel,
    adminComments: comments.trim(),
    decisionDate: nowIso,
    status: nextStatus,
    history: [
      {
        date: nowIso,
        actor: adminName || 'Admin',
        action: actionLabel,
        status: nextStatus,
        notes: comments.trim() || 'Approved without additional comments.',
      },
      ...(req.history || []),
    ],
    updatedAt: nowIso,
  };

  localStorage.setItem(EMERGENCY_REQUESTS_KEY, JSON.stringify(all));
  return all;
}

export async function submitEmergencyRoommateResponse({
  emergencyRequestId,
  roommateId,
  roommateName,
  choice, // 'YES' | 'NO'
}) {
  const all = readJson(EMERGENCY_REQUESTS_KEY, []);
  const idx = all.findIndex((r) => r.emergencyRequestId === emergencyRequestId);
  if (idx < 0) throw new Error('Emergency request not found.');

  const req = all[idx];
  const nowIso = new Date().toISOString();
  const nextStatus =
    choice === 'YES' ? EMERGENCY_STATUS.URGENT_SEARCHING : EMERGENCY_STATUS.AWAITING_CHECKOUT;

  const updatedResponses = [
    ...(req.roommateResponses || []).filter((r) => String(r.roommateId) !== String(roommateId)),
    {
      roommateId: roommateId || 'rm-1',
      roommateName: roommateName || 'Roommate',
      choice,
      respondedAt: nowIso,
    },
  ];

  all[idx] = {
    ...req,
    roommateResponses: updatedResponses,
    status: nextStatus,
    history: [
      {
        date: nowIso,
        actor: roommateName || 'Roommate',
        action: `Replacement Decision: ${choice}`,
        status: nextStatus,
        notes:
          choice === 'YES'
            ? 'Urgent Replacement Search initiated via Find Roommates & Module 10.'
            : 'Replacement not required; awaiting check-out.',
      },
      ...(req.history || []),
    ],
    updatedAt: nowIso,
  };

  localStorage.setItem(EMERGENCY_REQUESTS_KEY, JSON.stringify(all));
  pushNotification({
    targetRole: 'admin',
    title: 'Emergency Replacement Decision',
    message: `${req.emergencyRequestId}: Roommate selected ${choice} for replacement.`,
  });
  return all;
}

export function markEmergencyReplacementFound(emergencyRequestId, candidateId, candidateName) {
  const all = readJson(EMERGENCY_REQUESTS_KEY, []);
  const idx = all.findIndex((r) => r.emergencyRequestId === emergencyRequestId);
  if (idx < 0) throw new Error('Emergency request not found.');

  const nowIso = new Date().toISOString();
  all[idx] = {
    ...all[idx],
    replacementCandidateId: candidateId,
    replacementCandidateName: candidateName,
    status: EMERGENCY_STATUS.AWAITING_BOOKING,
    history: [
      {
        date: nowIso,
        actor: 'System',
        action: 'Urgent Replacement Match Linked',
        status: EMERGENCY_STATUS.AWAITING_BOOKING,
        notes: `Matched with ${candidateName}. Replacement must complete Module 14 & Module 15.`,
      },
      ...(all[idx].history || []),
    ],
    updatedAt: nowIso,
  };
  localStorage.setItem(EMERGENCY_REQUESTS_KEY, JSON.stringify(all));
  return all;
}

export function markEmergencyNoReplacement(emergencyRequestId) {
  const all = readJson(EMERGENCY_REQUESTS_KEY, []);
  const idx = all.findIndex((r) => r.emergencyRequestId === emergencyRequestId);
  if (idx < 0) throw new Error('Emergency request not found.');

  const nowIso = new Date().toISOString();
  all[idx] = {
    ...all[idx],
    status: EMERGENCY_STATUS.NO_REPLACEMENT_FOUND,
    history: [
      {
        date: nowIso,
        actor: 'System',
        action: 'No Replacement Found',
        status: EMERGENCY_STATUS.NO_REPLACEMENT_FOUND,
        notes: 'Admin notified for manual room allocation handling.',
      },
      ...(all[idx].history || []),
    ],
    updatedAt: nowIso,
  };
  localStorage.setItem(EMERGENCY_REQUESTS_KEY, JSON.stringify(all));
  pushNotification({
    targetRole: 'admin',
    title: 'No Urgent Replacement Found',
    message: `No replacement found for ${all[idx].emergencyRequestId} (${all[idx].roomNumber}).`,
  });
  return all;
}

export function completeEmergencyCheckOut(emergencyRequestId) {
  const all = readJson(EMERGENCY_REQUESTS_KEY, []);
  const idx = all.findIndex((r) => r.emergencyRequestId === emergencyRequestId);
  if (idx < 0) throw new Error('Emergency request not found.');

  const req = all[idx];
  if (req.adminDecision !== 'Approved') {
    throw new Error('Emergency leave must be approved by Admin before check-out.');
  }

  const checkedOutRecord = checkOutUserFromRoom(req.bookingId);
  const nowIso = new Date().toISOString();

  all[idx] = {
    ...req,
    checkOutDate: checkedOutRecord.checkOutDate,
    checkOutTime: checkedOutRecord.checkOutTime,
    status: EMERGENCY_STATUS.COMPLETED,
    history: [
      {
        date: nowIso,
        actor: req.userName,
        action: 'Completed Emergency Check-Out',
        status: EMERGENCY_STATUS.COMPLETED,
        notes: `Checked out on ${checkedOutRecord.checkOutDate} at ${checkedOutRecord.checkOutTime}; bed released.`,
      },
      ...(req.history || []),
    ],
    updatedAt: nowIso,
  };
  localStorage.setItem(EMERGENCY_REQUESTS_KEY, JSON.stringify(all));
  return all;
}
