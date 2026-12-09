// Module 20: Check-out Management & Stay History Service
// Integrates with Module 14 (Bookings), Module 15 (Check-in/Check-out),
// Module 16 (My Room), and Module 19 (Smart Replacement).

import { checkOutUserFromRoom } from './checkinService';
import { pushNotification } from './emergencyLeaveService';
import { dispatchNotification } from './notificationService';

const CHECKOUT_REQUESTS_KEY = 'cozykin_checkout_requests_v1';
const STAY_HISTORY_KEY = 'cozykin_stay_history_v1';
const USER_BOOKINGS_KEY = 'cozykin_user_bookings_v1';
const MEMBERSHIPS_KEY = 'cozykin_memberships_v1';

export const INSPECTION_AREAS = [
  'Walls',
  'Bed and Mattress',
  'Furniture',
  'Electrical Appliances',
  'Bathroom',
  'Windows and Doors',
  'General Cleanliness',
];

export const CONDITION_OPTIONS = ['Good', 'Needs Cleaning', 'Minor Damage', 'Major Damage'];

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function calculateStayDurationMonthsDays(joiningDateStr, leavingDateStr) {
  if (!joiningDateStr || !leavingDateStr) {
    return { months: 0, days: 0, totalDays: 0, label: '0 Months' };
  }
  const start = new Date(`${joiningDateStr}T00:00:00`);
  const end = new Date(`${leavingDateStr}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return { months: 0, days: 0, totalDays: 0, label: '0 Months' };
  }

  let months =
    (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  let days = end.getDate() - start.getDate();
  if (days < 0) {
    months = Math.max(0, months - 1);
    const prevMonthEnd = new Date(end.getFullYear(), end.getMonth(), 0);
    days += prevMonthEnd.getDate();
  }
  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000));
  const label =
    days === 0
      ? `${months} ${months === 1 ? 'Month' : 'Months'}`
      : `${months} ${months === 1 ? 'Month' : 'Months'}, ${days} ${days === 1 ? 'Day' : 'Days'}`;
  return { months, days, totalDays, label };
}

export function calculateFinancialSettlement({
  monthlyRent,
  originalDeposit,
  joiningDate,
  actualLeavingDate,
  pendingRent = 0,
  damageCharges = 0,
  otherCharges = 0,
}) {
  const duration = calculateStayDurationMonthsDays(joiningDate, actualLeavingDate);
  const exactMonthsEquivalent = duration.months + duration.days / 30;
  const finalRent = Math.round(Number(monthlyRent || 0) * Math.max(1, exactMonthsEquivalent));

  const validDeductions =
    Math.max(0, Number(pendingRent || 0)) +
    Math.max(0, Number(damageCharges || 0)) +
    Math.max(0, Number(otherCharges || 0));

  const refundableDeposit = Math.max(0, Number(originalDeposit || 0) - validDeductions);

  return {
    durationLabel: duration.label,
    finalRent,
    validDeductions,
    refundableDeposit,
  };
}

export function getUserCheckOutRequests(userId) {
  const list = readJson(CHECKOUT_REQUESTS_KEY, []);
  if (!userId) return list;
  return list.filter((r) => String(r.userId) === String(userId));
}

export function getAllCheckOutRequestsForAdmin() {
  return readJson(CHECKOUT_REQUESTS_KEY, []);
}

export function getUserStayHistory(userId) {
  const list = readJson(STAY_HISTORY_KEY, []);
  if (!userId) return list;
  return list.filter((h) => String(h.userId) === String(userId));
}

export function submitCheckOutRequest({
  userId,
  userName,
  booking,
  activeCheckIn,
  expectedLeavingDate,
  reason = '',
  studentPhotos = [],
}) {
  if (!activeCheckIn || !booking) {
    throw new Error('An active checked-in room allocation is required to request check-out.');
  }
  if (!expectedLeavingDate) {
    throw new Error('Please select your expected leaving date.');
  }

  const all = readJson(CHECKOUT_REQUESTS_KEY, []);
  const duplicate = all.find(
    (r) =>
      r.bookingId === activeCheckIn.bookingId &&
      r.status !== 'Rejected' &&
      r.status !== 'Completed'
  );
  if (duplicate) {
    throw new Error('An active check-out request already exists for this booking.');
  }

  const joiningDate = booking.joiningDate || activeCheckIn.checkInDate;
  const monthlyRent = Number(booking.rentDetails?.monthlyRent || 0);
  const originalDeposit = Number(booking.depositDetails?.advanceDeposit || 0);

  const financials = calculateFinancialSettlement({
    monthlyRent,
    originalDeposit,
    joiningDate,
    actualLeavingDate: expectedLeavingDate,
  });

  const initialInspection = INSPECTION_AREAS.reduce((acc, area) => {
    acc[area] = 'Good';
    return acc;
  }, {});

  const nowIso = new Date().toISOString();
  const newReq = {
    checkOutRequestId: `CHKOUT-${Date.now().toString().slice(-5)}`,
    userId: userId || 'usr-101',
    userName: userName || 'Cozykin Member',
    bookingId: activeCheckIn.bookingId,
    roomId: activeCheckIn.roomId,
    roomNumber: activeCheckIn.roomNumber,
    roomTitle: activeCheckIn.roomTitle,
    allocatedBed: activeCheckIn.allocatedBed,
    joiningDate,
    expectedLeavingDate,
    actualLeavingDate: expectedLeavingDate,
    reason: reason.trim(),
    status: 'Pending', // Pending | Approved | Rejected | Completed
    stayDurationLabel: financials.durationLabel,
    monthlyRent,
    finalRent: financials.finalRent,
    originalDeposit,
    pendingRent: 0,
    damageCharges: 0,
    otherCharges: 0,
    refundableDeposit: financials.refundableDeposit,
    settlementStatus: 'Pending Inspection',
    paymentStatus: booking.depositDetails?.paymentStatus || 'Pending',
    inspectionCompleted: false,
    inspectionStatus: 'Pending',
    inspectionItems: initialInspection,
    inspectionRemarks: '',
    studentPhotos,
    adminPhotos: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  localStorage.setItem(CHECKOUT_REQUESTS_KEY, JSON.stringify([newReq, ...all]));
  pushNotification({
    targetRole: 'admin',
    title: 'New Check-Out Request',
    message: `${newReq.userName} requested check-out for ${newReq.roomNumber} (${expectedLeavingDate}).`,
  });

  return getUserCheckOutRequests(userId);
}

export function adminUpdateCheckOut({
  checkOutRequestId,
  action, // 'approve' | 'reject' | 'update_date' | 'save_inspection' | 'approve_refund' | 'complete'
  actualLeavingDate,
  inspectionItems,
  inspectionRemarks,
  pendingRent,
  damageCharges,
  otherCharges,
  adminPhotos,
}) {
  const all = readJson(CHECKOUT_REQUESTS_KEY, []);
  const idx = all.findIndex((r) => r.checkOutRequestId === checkOutRequestId);
  if (idx < 0) throw new Error('Check-out request not found.');

  const req = all[idx];
  const nowIso = new Date().toISOString();

  const nextActualDate = actualLeavingDate || req.actualLeavingDate;
  const nextPendingRent =
    pendingRent !== undefined ? Number(pendingRent) : req.pendingRent;
  const nextDamage =
    damageCharges !== undefined ? Number(damageCharges) : req.damageCharges;
  const nextOther = otherCharges !== undefined ? Number(otherCharges) : req.otherCharges;

  const financials = calculateFinancialSettlement({
    monthlyRent: req.monthlyRent,
    originalDeposit: req.originalDeposit,
    joiningDate: req.joiningDate,
    actualLeavingDate: nextActualDate,
    pendingRent: nextPendingRent,
    damageCharges: nextDamage,
    otherCharges: nextOther,
  });

  let updated = {
    ...req,
    actualLeavingDate: nextActualDate,
    stayDurationLabel: financials.durationLabel,
    finalRent: financials.finalRent,
    pendingRent: nextPendingRent,
    damageCharges: nextDamage,
    otherCharges: nextOther,
    refundableDeposit: financials.refundableDeposit,
    updatedAt: nowIso,
  };

  if (action === 'approve') {
    updated.status = 'Approved';
  } else if (action === 'reject') {
    updated.status = 'Rejected';
  } else if (action === 'save_inspection') {
    updated.inspectionItems = inspectionItems || req.inspectionItems;
    updated.inspectionRemarks = inspectionRemarks ?? req.inspectionRemarks;
    updated.adminPhotos = adminPhotos || req.adminPhotos;
    updated.inspectionCompleted = true;
    updated.inspectionStatus = 'Completed';
  } else if (action === 'approve_refund') {
    updated.settlementStatus = 'Approved for Refund';
    updated.paymentStatus = 'Settled';
  } else if (action === 'complete') {
    // Release bed & update leaving tenant's check-in, booking, membership & stay history
    try {
      checkOutUserFromRoom(req.bookingId);
    } catch {
      // Ignore if already checked out
    }

    // Update leaving tenant's booking status without touching other tenants' bookings
    const allBookings = readJson(USER_BOOKINGS_KEY, []);
    const nextBookings = allBookings.map((b) =>
      b.bookingId === req.bookingId
        ? { ...b, bookingStatus: 'Checked Out', updatedAt: nowIso }
        : b
    );
    localStorage.setItem(USER_BOOKINGS_KEY, JSON.stringify(nextBookings));

    // Update membership if present
    const allMemberships = readJson(MEMBERSHIPS_KEY, []);
    const nextMem = allMemberships.map((m) =>
      m.bookingId === req.bookingId ? { ...m, status: 'Completed', updatedAt: nowIso } : m
    );
    localStorage.setItem(MEMBERSHIPS_KEY, JSON.stringify(nextMem));

    updated.status = 'Completed';
    updated.settlementStatus =
      updated.settlementStatus === 'Pending Inspection'
        ? 'Settled'
        : updated.settlementStatus;

    // Save to Stay History
    const history = readJson(STAY_HISTORY_KEY, []);
    history.unshift({
      historyId: `STAY-${Date.now().toString().slice(-5)}`,
      userId: req.userId,
      bookingId: req.bookingId,
      accommodationName: req.roomTitle,
      roomNumber: req.roomNumber,
      joiningDate: req.joiningDate,
      checkOutDate: nextActualDate,
      totalStayDuration: financials.durationLabel,
      totalRentPaid: financials.finalRent,
      depositSettlement: `₹${financials.refundableDeposit.toLocaleString('en-IN')} Refunded (${updated.settlementStatus})`,
      checkoutStatus: 'Completed',
      createdAt: nowIso,
    });
    localStorage.setItem(STAY_HISTORY_KEY, JSON.stringify(history));

    pushNotification({
      targetRole: 'user',
      targetUserId: req.userId,
      title: 'Check-Out Completed',
      message: `Your check-out for ${req.roomNumber} is complete. Refundable deposit: ₹${financials.refundableDeposit.toLocaleString('en-IN')}.`,
    });
    dispatchNotification({
      type: 'Check-out',
      targetRole: 'user',
      targetUserId: req.userId,
      variables: {
        roomNumber: req.roomNumber,
        requestId: req.checkOutRequestId,
        status: 'Completed',
        amount: financials.refundableDeposit.toLocaleString('en-IN'),
      },
      actionTab: 'checkout',
      eventKey: `checkout-complete-${req.checkOutRequestId}`,
    });
    dispatchNotification({
      type: 'Review Reminder',
      targetRole: 'user',
      targetUserId: req.userId,
      variables: {
        roomNumber: req.roomNumber,
        bookingId: req.bookingId,
      },
      actionTab: 'reviews',
      eventKey: `review-reminder-${req.bookingId}`,
    });
  }

  all[idx] = updated;
  localStorage.setItem(CHECKOUT_REQUESTS_KEY, JSON.stringify(all));
  return all;
}
