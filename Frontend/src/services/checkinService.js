// Module 15: Check-in Management Service
// Connects directly to Module 14 confirmed bookings, validates joining date,
// room/bed allocation, agreement acceptance, and room condition photos.

import {
  BOOKING_STATUS,
  getRoomById,
  markBookingCheckedIn,
  releaseRoomBed,
} from './roomBookingService';
import { dispatchNotification } from './notificationService';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';
const CHECKINS_STORAGE_KEY = 'cozykin_checkins_v1';

export const ALLOWED_CONDITION_PHOTO_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const MAX_CONDITION_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readAllCheckIns() {
  try {
    const raw = localStorage.getItem(CHECKINS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function getUserCheckIns(userId) {
  const list = readAllCheckIns();
  if (!userId) return list;
  return list.filter((c) => String(c.userId) === String(userId));
}

export function getCheckInByBookingId(bookingId) {
  const list = readAllCheckIns();
  return list.find((c) => c.bookingId === bookingId) || null;
}

export function getActiveOccupantsForRoom(roomId) {
  const list = readAllCheckIns();
  return list.filter(
    (c) => String(c.roomId) === String(roomId) && c.checkInStatus === 'Checked In'
  );
}

export function calculateExpectedLeavingDate(joiningDate, stayDurationMonths) {
  if (!joiningDate || !stayDurationMonths) return 'Not Available';
  const start = new Date(`${joiningDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 'Not Available';
  const end = new Date(start);
  end.setMonth(end.getMonth() + Number(stayDurationMonths));
  return end.toLocaleDateString('en-CA');
}

export function calculateElapsedStayDuration(checkInDateStr, moveOutDateStr = null) {
  if (!checkInDateStr) return '0 months, 0 days';
  const start = new Date(`${checkInDateStr}T00:00:00`);
  const end = moveOutDateStr ? new Date(`${moveOutDateStr}T00:00:00`) : new Date();
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return '0 months, 0 days';
  }
  let months =
    (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  let days = end.getDate() - start.getDate();
  if (days < 0) {
    months = Math.max(0, months - 1);
    const prevMonthEnd = new Date(end.getFullYear(), end.getMonth(), 0);
    days += prevMonthEnd.getDate();
  }
  return `${months} ${months === 1 ? 'month' : 'months'}, ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function validateCheckInEligibility(booking) {
  if (!booking) {
    return { eligible: false, reason: 'Booking record not found.' };
  }
  if (booking.bookingStatus === BOOKING_STATUS.CHECKED_IN) {
    return { eligible: false, reason: 'You have already checked in for this booking.' };
  }
  if (booking.bookingStatus !== BOOKING_STATUS.CONFIRMED) {
    return {
      eligible: false,
      reason: `Check-in is only allowed for confirmed bookings (current status: ${booking.bookingStatus}).`,
    };
  }
  if (!booking.roomNumber || !booking.allocatedBed) {
    return {
      eligible: false,
      reason: 'Room number or bed allocation is still pending.',
    };
  }

  const todayStr = getTodayDateStr();
  if (booking.joiningDate && todayStr < booking.joiningDate && !booking.earlyCheckInApproved) {
    return {
      eligible: false,
      reason: `Check-in opens on your approved joining date (${booking.joiningDate}) unless an admin approves early check-in.`,
    };
  }

  return { eligible: true, reason: '' };
}

export async function submitCheckIn({
  booking,
  userId,
  agreementAccepted,
  agreementAcceptedAt,
  conditionPhotos,
}) {
  const eligibility = validateCheckInEligibility(booking);
  if (!eligibility.eligible) {
    throw new Error(eligibility.reason);
  }

  const existingForBooking = getCheckInByBookingId(booking.bookingId);
  if (existingForBooking) {
    throw new Error('Duplicate check-in prevented: this booking is already checked in.');
  }

  // Prevent duplicate active occupant on same room + bed
  const allCheckIns = readAllCheckIns();
  const bedConflict = allCheckIns.find(
    (c) =>
      String(c.roomId) === String(booking.roomId) &&
      c.allocatedBed === booking.allocatedBed &&
      c.checkInStatus === 'Checked In'
  );
  if (bedConflict) {
    throw new Error(`${booking.allocatedBed} in ${booking.roomNumber} is already occupied.`);
  }

  if (!agreementAccepted) {
    throw new Error('Please review and accept the Check-in Agreement before confirming.');
  }

  if (!conditionPhotos || conditionPhotos.length === 0) {
    throw new Error('Please upload at least one room condition photo before check-in.');
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/checkins`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        bookingId: booking.bookingId,
        roomId: booking.roomId,
        roomNumber: booking.roomNumber,
        allocatedBed: booking.allocatedBed,
        agreementAccepted,
        agreementAcceptedAt,
        conditionPhotos,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Check-in submission failed.');
    }
    return data;
  }

  const now = new Date();
  const room = getRoomById(booking.roomId);

  const newCheckIn = {
    checkInId: `CHK-${Date.now().toString().slice(-5)}`,
    bookingId: booking.bookingId,
    userId: userId || booking.userId || 'usr-101',
    roomId: booking.roomId,
    roomNumber: booking.roomNumber,
    roomTitle: booking.roomTitle,
    location: booking.location,
    allocatedBed: booking.allocatedBed,
    checkInDate: now.toLocaleDateString('en-CA'),
    checkInTime: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    agreementAccepted: true,
    agreementAcceptedAt: agreementAcceptedAt || now.toISOString(),
    conditionPhotos: conditionPhotos.map((p) => ({
      name: p.name,
      dataUrl: p.dataUrl,
    })),
    occupantsSummary: room?.currentOccupants || [],
    checkInStatus: 'Checked In',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  localStorage.setItem(CHECKINS_STORAGE_KEY, JSON.stringify([newCheckIn, ...allCheckIns]));
  markBookingCheckedIn(booking.bookingId);
  dispatchNotification({
    type: 'Check-in',
    targetRole: 'user',
    targetUserId: newCheckIn.userId,
    variables: {
      roomNumber: newCheckIn.roomNumber,
      bed: newCheckIn.allocatedBed,
      date: newCheckIn.checkInDate,
    },
    actionTab: 'my-room',
    eventKey: `checkin-${newCheckIn.checkInId}`,
  });

  return newCheckIn;
}

export function checkOutUserFromRoom(bookingId) {
  const allCheckIns = readAllCheckIns();
  const idx = allCheckIns.findIndex(
    (c) => c.bookingId === bookingId && c.checkInStatus === 'Checked In'
  );
  if (idx < 0) {
    throw new Error('Active check-in record not found for check-out.');
  }
  const now = new Date();
  const checkOutDate = now.toLocaleDateString('en-CA');
  const checkOutTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  allCheckIns[idx] = {
    ...allCheckIns[idx],
    checkInStatus: 'Checked Out',
    checkOutDate,
    checkOutTime,
    updatedAt: now.toISOString(),
  };
  localStorage.setItem(CHECKINS_STORAGE_KEY, JSON.stringify(allCheckIns));
  releaseRoomBed(allCheckIns[idx].roomId, 1);
  return allCheckIns[idx];
}
