// Module 17: Normal Leave Request & Replacement Matching Workflow Service
// Integrates with Module 16 (My Room), Admin Dashboard, Module 10 (Match Request),
// and Module 15 (Check-in / Check-out).

import { getActiveOccupantsForRoom, checkOutUserFromRoom } from './checkinService';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';
const LEAVE_REQUESTS_KEY = 'cozykin_leave_requests_v1';

export const REQUIRED_NOTICE_DAYS = 30;

export const LEAVE_STATUS = {
  PENDING_ADMIN: 'Pending Admin Approval',
  REJECTED: 'Rejected',
  APPROVED: 'Approved',
  NOTICE_INSUFFICIENT: 'Notice Period Insufficient',
  AWAITING_ROOMMATE: 'Awaiting Roommate Response',
  REPLACEMENT_REQUIRED: 'Replacement Required',
  REPLACEMENT_NOT_REQUIRED: 'Replacement Not Required',
  REPLACEMENT_SEARCHING: 'Replacement Searching',
  REPLACEMENT_CONFIRMED: 'Replacement Match Confirmed',
  AWAITING_REPLACEMENT_BOOKING: 'Awaiting Replacement Booking',
  AWAITING_REPLACEMENT_CHECKIN: 'Awaiting Replacement Check-in',
  SCHEDULED_CHECKOUT: 'Scheduled for Check-out',
  CHECKED_OUT: 'Checked Out',
  COMPLETED: 'Completed',
};

export function calculateNoticePeriodDays(requestDateStr, expectedLeavingDateStr) {
  if (!requestDateStr || !expectedLeavingDateStr) return null;
  const reqDate = new Date(`${requestDateStr}T00:00:00`);
  const leaveDate = new Date(`${expectedLeavingDateStr}T00:00:00`);
  if (Number.isNaN(reqDate.getTime()) || Number.isNaN(leaveDate.getTime())) return null;
  return Math.round((leaveDate.getTime() - reqDate.getTime()) / (1000 * 60 * 60 * 24));
}

function readAllLeaveRequests() {
  try {
    const raw = localStorage.getItem(LEAVE_REQUESTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveAllLeaveRequests(list) {
  localStorage.setItem(LEAVE_REQUESTS_KEY, JSON.stringify(list));
  return list;
}

export function getUserLeaveRequests(userId) {
  const list = readAllLeaveRequests();
  if (!userId) return list;
  return list.filter((r) => String(r.userId) === String(userId));
}

export function getAllLeaveRequestsForAdmin() {
  return readAllLeaveRequests();
}

export async function submitLeaveRequest({
  userId,
  userName,
  bookingId,
  roomId,
  roomNumber,
  allocatedBed,
  joiningDate,
  requestDate,
  expectedLeavingDate,
  leavingReason,
  additionalNotes = '',
}) {
  if (!bookingId || !roomId) {
    throw new Error('An active checked-in room allocation is required to submit a leave request.');
  }
  if (!expectedLeavingDate) {
    throw new Error('Please select an Expected Leaving Date.');
  }

  const noticeDays = calculateNoticePeriodDays(requestDate, expectedLeavingDate);
  if (noticeDays === null || noticeDays < 0) {
    throw new Error('Expected Leaving Date must be today or a future date.');
  }
  if (!leavingReason || !leavingReason.trim()) {
    throw new Error('Please provide a Leaving Reason.');
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/leave-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        bookingId,
        roomId,
        roomNumber,
        allocatedBed,
        requestDate,
        expectedLeavingDate,
        noticeDays,
        leavingReason,
        additionalNotes,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Unable to submit leave request.');
    }
    return data;
  }

  const all = readAllLeaveRequests();
  const duplicate = all.find(
    (r) =>
      r.bookingId === bookingId &&
      r.status !== LEAVE_STATUS.REJECTED &&
      r.status !== LEAVE_STATUS.COMPLETED &&
      r.status !== LEAVE_STATUS.CHECKED_OUT
  );
  if (duplicate) {
    throw new Error('An active leave request already exists for this booking.');
  }

  const nowIso = new Date().toISOString();
  const noticeSatisfied = noticeDays >= REQUIRED_NOTICE_DAYS;

  const newReq = {
    requestId: `LVR-${Date.now().toString().slice(-5)}`,
    userId: userId || 'usr-101',
    userName: userName || 'Cozykin Member',
    bookingId,
    roomId,
    roomNumber,
    allocatedBed: allocatedBed || 'Bed 1',
    joiningDate: joiningDate || '',
    requestDate,
    expectedLeavingDate,
    noticePeriodDays: noticeDays,
    requiredNoticeDays: REQUIRED_NOTICE_DAYS,
    noticePeriodSatisfied: noticeSatisfied,
    leavingReason: leavingReason.trim(),
    additionalNotes: additionalNotes.trim(),
    adminDecision: 'Pending',
    adminDecidedAt: null,
    rejectionReason: '',
    remainingRoommateCount: 0,
    replacementResponse: null, // 'YES' | 'NO' | null
    replacementCandidateId: null,
    replacementCandidateName: '',
    checkOutDate: null,
    checkOutTime: null,
    status: LEAVE_STATUS.PENDING_ADMIN,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  saveAllLeaveRequests([newReq, ...all]);
  return getUserLeaveRequests(userId);
}

export async function adminProcessLeaveRequest({ requestId, decision, rejectionReason = '' }) {
  const all = readAllLeaveRequests();
  const idx = all.findIndex((r) => r.requestId === requestId);
  if (idx < 0) throw new Error('Leave request not found.');

  const req = all[idx];
  const nowIso = new Date().toISOString();

  if (decision === 'reject') {
    if (!rejectionReason.trim()) {
      throw new Error('Please enter a rejection reason.');
    }
    all[idx] = {
      ...req,
      adminDecision: 'Rejected',
      adminDecidedAt: nowIso,
      rejectionReason: rejectionReason.trim(),
      status: LEAVE_STATUS.REJECTED,
      updatedAt: nowIso,
    };
    return saveAllLeaveRequests([...all]);
  }

  // Admin Approved: check remaining active occupants in the same room
  const activeOccupants = getActiveOccupantsForRoom(req.roomId);
  const remainingRoommates = activeOccupants.filter(
    (occ) => String(occ.userId) !== String(req.userId)
  );

  all[idx] = {
    ...req,
    adminDecision: 'Approved',
    adminDecidedAt: nowIso,
    remainingRoommateCount: remainingRoommates.length,
    status:
      remainingRoommates.length > 0
        ? LEAVE_STATUS.AWAITING_ROOMMATE
        : LEAVE_STATUS.SCHEDULED_CHECKOUT,
    updatedAt: nowIso,
  };

  return saveAllLeaveRequests([...all]);
}

export async function submitRoommateReplacementResponse(requestId, responseChoice) {
  const all = readAllLeaveRequests();
  const idx = all.findIndex((r) => r.requestId === requestId);
  if (idx < 0) throw new Error('Leave request not found.');

  const nowIso = new Date().toISOString();
  const isYes = responseChoice === 'YES';

  all[idx] = {
    ...all[idx],
    replacementResponse: isYes ? 'YES' : 'NO',
    status: isYes ? LEAVE_STATUS.REPLACEMENT_SEARCHING : LEAVE_STATUS.SCHEDULED_CHECKOUT,
    updatedAt: nowIso,
  };

  return saveAllLeaveRequests([...all]);
}

export async function confirmReplacementCandidate(requestId, candidateId, candidateName) {
  const all = readAllLeaveRequests();
  const idx = all.findIndex((r) => r.requestId === requestId);
  if (idx < 0) throw new Error('Leave request not found.');

  const nowIso = new Date().toISOString();
  all[idx] = {
    ...all[idx],
    replacementCandidateId: candidateId,
    replacementCandidateName: candidateName,
    status: LEAVE_STATUS.AWAITING_REPLACEMENT_BOOKING,
    updatedAt: nowIso,
  };
  return saveAllLeaveRequests([...all]);
}

export async function completeScheduledCheckOut(requestId) {
  const all = readAllLeaveRequests();
  const idx = all.findIndex((r) => r.requestId === requestId);
  if (idx < 0) throw new Error('Leave request not found.');

  const req = all[idx];
  if (req.adminDecision !== 'Approved') {
    throw new Error('Leave request must be approved by Admin before check-out.');
  }

  const checkedOutRecord = checkOutUserFromRoom(req.bookingId);
  const nowIso = new Date().toISOString();

  all[idx] = {
    ...req,
    checkOutDate: checkedOutRecord.checkOutDate,
    checkOutTime: checkedOutRecord.checkOutTime,
    status: req.replacementCandidateId
      ? LEAVE_STATUS.AWAITING_REPLACEMENT_CHECKIN
      : LEAVE_STATUS.COMPLETED,
    updatedAt: nowIso,
  };

  return saveAllLeaveRequests([...all]);
}
