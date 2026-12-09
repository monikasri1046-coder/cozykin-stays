// Module 13 & Module 14: Room Search, Availability, Booking Management & Admin Approval Service
// Persists room bed inventory and booking lifecycle in localStorage for frontend testing,
// and exposes REST API hooks via VITE_API_URL for MySQL backend integration.

import { roomsData } from '../data/roomsData';
import { dispatchNotification } from './notificationService';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';
const ROOMS_INVENTORY_KEY = 'cozykin_rooms_inventory_v1';
const USER_BOOKINGS_KEY = 'cozykin_user_bookings_v1';

export const BOOKING_STATUS = {
  PENDING_ADMIN: 'Pending Admin Approval',
  APPROVED_VERIFYING: 'Approved – Availability Verification Pending',
  CONFIRMED: 'Booking Confirmed',
  CHECKED_IN: 'Checked In',
  REJECTED: 'Rejected',
  AVAILABILITY_FAILED: 'Availability Failed',
  CANCELLED: 'Cancelled',
};

export function getRoomsInventory() {
  try {
    const raw = localStorage.getItem(ROOMS_INVENTORY_KEY);
    if (!raw) {
      localStorage.setItem(ROOMS_INVENTORY_KEY, JSON.stringify(roomsData));
      return roomsData;
    }
    return JSON.parse(raw);
  } catch {
    return roomsData;
  }
}

export function getRoomById(roomId) {
  const rooms = getRoomsInventory();
  return rooms.find((r) => String(r.id) === String(roomId)) || null;
}

export async function checkRoomAvailability(roomId) {
  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/rooms/${roomId}/availability`, {
      credentials: 'include',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Unable to check room availability.');
    }
    return data;
  }

  const room = getRoomById(roomId);
  if (!room) {
    return {
      status: 'Unavailable',
      availableBeds: 0,
      capacity: 0,
      expectedAvailability: 'N/A',
      message: 'Room listing not found.',
    };
  }

  if (room.availableBeds > 0) {
    return {
      status: 'Available',
      availableBeds: room.availableBeds,
      capacity: room.capacity,
      expectedAvailability: room.expectedAvailability,
      message: `Available (${room.availableBeds} of ${room.capacity} beds available).`,
    };
  }

  return {
    status: 'Fully Occupied',
    availableBeds: 0,
    capacity: room.capacity,
    expectedAvailability: room.expectedAvailability,
    message: `Fully Occupied. Expected availability: ${room.expectedAvailability}.`,
  };
}

function readAllBookings() {
  try {
    const raw = localStorage.getItem(USER_BOOKINGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function getUserBookings(userId) {
  const list = readAllBookings();
  if (!userId) return list;
  return list.filter((b) => String(b.userId) === String(userId));
}

export function getAllBookingsForAdmin() {
  return readAllBookings();
}

export async function submitBookingRequest({
  userId,
  userName,
  roomId,
  joiningDate,
  stayDurationMonths,
  bedsRequested = 1,
  agreementAccepted,
  agreementAcceptedAt,
  notes = '',
}) {
  if (!joiningDate) {
    throw new Error('Please select an expected joining date.');
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const chosenDate = new Date(`${joiningDate}T00:00:00`);
  if (Number.isNaN(chosenDate.getTime()) || chosenDate < today) {
    throw new Error('Joining date must be today or a valid future date.');
  }

  const duration = Number(stayDurationMonths);
  if (!duration || duration < 1) {
    throw new Error('Please select a valid stay duration.');
  }

  if (!agreementAccepted) {
    throw new Error('You must accept the Room Booking Agreement before confirming.');
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        roomId,
        joiningDate,
        stayDurationMonths: duration,
        bedsRequested,
        agreementAccepted,
        agreementAcceptedAt,
        notes,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Booking request submission failed.');
    }
    return data;
  }

  const room = getRoomById(roomId);
  if (!room) throw new Error('Selected room was not found.');

  if (room.availableBeds <= 0 || bedsRequested > room.availableBeds) {
    throw new Error('Selected room has insufficient available beds.');
  }

  const existingBookings = getUserBookings(userId);
  const duplicate = existingBookings.find(
    (b) =>
      String(b.roomId) === String(roomId) &&
      b.bookingStatus !== BOOKING_STATUS.REJECTED &&
      b.bookingStatus !== BOOKING_STATUS.CANCELLED &&
      b.bookingStatus !== BOOKING_STATUS.AVAILABILITY_FAILED
  );
  if (duplicate) {
    throw new Error('You already have an active or pending booking for this room.');
  }

  const nowIso = new Date().toISOString();
  const estimatedTotalRent = Number(room.rent) * duration;

  const newBooking = {
    bookingId: `BKG-${Date.now().toString().slice(-5)}`,
    userId: userId || 'usr-101',
    userName: userName || 'Cozykin Member',
    roomId: room.id,
    roomCode: room.roomCode,
    roomTitle: room.title,
    location: room.location,
    joiningDate,
    stayDurationMonths: duration,
    bedsBooked: bedsRequested,
    rentDetails: {
      monthlyRent: room.rent,
      estimatedTotalRent,
      electricityCharges: room.electricityCharges,
      waterCharges: room.waterCharges,
      internetCharges: room.internetCharges,
    },
    depositDetails: {
      advanceDeposit: room.deposit,
      paymentStatus: 'Pending Admin Approval',
      conditions: 'Refundable at move-out subject to 30-day notice and property inspection.',
    },
    agreementAccepted: true,
    agreementAcceptedAt: agreementAcceptedAt || nowIso,
    adminApprovalStatus: 'Pending',
    availabilityVerificationStatus: 'Pending',
    bookingStatus: BOOKING_STATUS.PENDING_ADMIN,
    adminNotes: '',
    notes: notes.trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const allBookings = readAllBookings();
  localStorage.setItem(USER_BOOKINGS_KEY, JSON.stringify([newBooking, ...allBookings]));
  return newBooking;
}

export async function adminProcessBooking({ bookingId, decision, adminNotes = '' }) {
  const allBookings = readAllBookings();
  const idx = allBookings.findIndex((b) => b.bookingId === bookingId);
  if (idx < 0) throw new Error('Booking request not found.');

  const booking = allBookings[idx];
  const nowIso = new Date().toISOString();

  if (decision === 'reject') {
    allBookings[idx] = {
      ...booking,
      adminApprovalStatus: 'Rejected',
      availabilityVerificationStatus: 'Not Applicable',
      bookingStatus: BOOKING_STATUS.REJECTED,
      adminNotes: adminNotes.trim() || 'Rejected by administrator.',
      updatedAt: nowIso,
    };
    localStorage.setItem(USER_BOOKINGS_KEY, JSON.stringify(allBookings));
    return allBookings;
  }

  // Step 1: Admin Approved -> Availability Verification Pending
  // Step 2: Final Room Availability Verification against live inventory
  const rooms = getRoomsInventory();
  const roomIdx = rooms.findIndex((r) => String(r.id) === String(booking.roomId));
  const room = roomIdx >= 0 ? rooms[roomIdx] : null;

  if (!room || room.availableBeds < (booking.bedsBooked || 1)) {
    allBookings[idx] = {
      ...booking,
      adminApprovalStatus: 'Approved',
      availabilityVerificationStatus: 'Failed',
      bookingStatus: BOOKING_STATUS.AVAILABILITY_FAILED,
      adminNotes:
        adminNotes.trim() ||
        'Final availability check failed: requested beds are no longer available.',
      updatedAt: nowIso,
    };
    localStorage.setItem(USER_BOOKINGS_KEY, JSON.stringify(allBookings));
    return allBookings;
  }

  // Allocate unique Room Number and Bed Number preventing duplicate bed allocation
  const occupiedBeds = allBookings
    .filter(
      (b) =>
        String(b.roomId) === String(booking.roomId) &&
        (b.bookingStatus === BOOKING_STATUS.CONFIRMED ||
          b.bookingStatus === BOOKING_STATUS.CHECKED_IN) &&
        b.allocatedBed
    )
    .map((b) => b.allocatedBed);

  let assignedBed = '';
  for (let i = 1; i <= (room.capacity || 1); i += 1) {
    const candidateBed = `Bed ${i}`;
    if (!occupiedBeds.includes(candidateBed)) {
      assignedBed = candidateBed;
      break;
    }
  }
  if (!assignedBed) {
    assignedBed = `Bed ${(room.capacity || 1) - room.availableBeds + 1}`;
  }

  // Both Admin Approval and Final Room Availability Verification succeeded
  const nextBeds = room.availableBeds - (booking.bedsBooked || 1);
  rooms[roomIdx] = {
    ...room,
    availableBeds: nextBeds,
    expectedAvailability: nextBeds === 0 ? 'Fully Occupied' : room.expectedAvailability,
  };
  localStorage.setItem(ROOMS_INVENTORY_KEY, JSON.stringify(rooms));

  allBookings[idx] = {
    ...booking,
    adminApprovalStatus: 'Approved',
    availabilityVerificationStatus: 'Verified',
    bookingStatus: BOOKING_STATUS.CONFIRMED,
    roomNumber: room.roomCode,
    allocatedBed: assignedBed,
    earlyCheckInApproved: false,
    depositDetails: {
      ...booking.depositDetails,
      paymentStatus: 'Deposit Due',
    },
    adminNotes: adminNotes.trim() || `Approved & allocated ${room.roomCode} (${assignedBed}).`,
    updatedAt: nowIso,
  };
  localStorage.setItem(USER_BOOKINGS_KEY, JSON.stringify(allBookings));
  dispatchNotification({
    type: 'Booking',
    targetRole: 'user',
    targetUserId: booking.userId,
    variables: {
      bookingId: booking.bookingId,
      roomNumber: room.roomCode,
      status: BOOKING_STATUS.CONFIRMED,
    },
    actionTab: 'my-bookings',
    eventKey: `booking-confirmed-${booking.bookingId}`,
  });
  return allBookings;
}

export function approveEarlyCheckIn(bookingId) {
  const allBookings = readAllBookings();
  const idx = allBookings.findIndex((b) => b.bookingId === bookingId);
  if (idx < 0) throw new Error('Booking not found.');
  allBookings[idx] = {
    ...allBookings[idx],
    earlyCheckInApproved: true,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(USER_BOOKINGS_KEY, JSON.stringify(allBookings));
  return allBookings;
}

export function markBookingCheckedIn(bookingId) {
  const allBookings = readAllBookings();
  const idx = allBookings.findIndex((b) => b.bookingId === bookingId);
  if (idx < 0) return allBookings;
  allBookings[idx] = {
    ...allBookings[idx],
    bookingStatus: BOOKING_STATUS.CHECKED_IN,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(USER_BOOKINGS_KEY, JSON.stringify(allBookings));
  return allBookings;
}

export function releaseRoomBed(roomId, beds = 1) {
  const rooms = getRoomsInventory();
  const idx = rooms.findIndex((r) => String(r.id) === String(roomId));
  if (idx < 0) return rooms;
  const room = rooms[idx];
  const nextBeds = Math.min(room.capacity || 1, (room.availableBeds || 0) + beds);
  rooms[idx] = {
    ...room,
    availableBeds: nextBeds,
    expectedAvailability: nextBeds > 0 ? 'Available Now' : room.expectedAvailability,
  };
  localStorage.setItem(ROOMS_INVENTORY_KEY, JSON.stringify(rooms));
  return rooms;
}

export function cancelUserBooking(bookingId, userId) {
  const allBookings = readAllBookings();
  const idx = allBookings.findIndex(
    (b) => b.bookingId === bookingId && String(b.userId) === String(userId || 'usr-101')
  );
  if (idx < 0) throw new Error('Booking not found.');
  if (allBookings[idx].bookingStatus !== BOOKING_STATUS.PENDING_ADMIN) {
    throw new Error('Only bookings pending admin approval can be cancelled.');
  }

  allBookings[idx] = {
    ...allBookings[idx],
    bookingStatus: BOOKING_STATUS.CANCELLED,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(USER_BOOKINGS_KEY, JSON.stringify(allBookings));
  return allBookings.filter((b) => String(b.userId) === String(userId || 'usr-101'));
}
