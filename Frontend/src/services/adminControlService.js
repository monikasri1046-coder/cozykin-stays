// Part 4: Centralized Admin Control Service
// Aggregates dynamic stats across all Cozykin Stays stores (Modules 1-22),
// manages Users, Categories, Rooms, Complaints, Settings, Admin Accounts, and Audit Logs.

import { getRoomsInventory } from './roomBookingService';
import { getAllBookingsForAdmin } from './roomBookingService';
import { getUserCheckIns } from './checkinService';
import { getAllLeaveRequestsForAdmin } from './leaveRequestService';
import { getAllEmergencyRequestsForAdmin } from './emergencyLeaveService';
import { getAllReplacementWorkflowsForAdmin } from './smartReplacementService';
import { getAllCheckOutRequestsForAdmin } from './checkoutService';
import { getAllReviews } from './reviewService';
import { getAdminVerificationRecords } from './verificationService';
import { getMatchRequests } from './matchRequestService';
import { dispatchNotification } from './notificationService';

const USERS_KEY = 'cozykin_admin_users_v1';
const CATEGORIES_KEY = 'cozykin_categories_v1';
const ROOMS_INVENTORY_KEY = 'cozykin_rooms_inventory_v1';
const COMPLAINTS_KEY = 'cozykin_complaints_v1';
const SETTINGS_KEY = 'cozykin_system_settings_v1';
const ADMINS_KEY = 'cozykin_admin_accounts_v1';
const AUDIT_LOGS_KEY = 'cozykin_audit_logs_v1';
const CHAT_REPORTS_KEY = 'cozykin_chat_reports_v1';
const CALL_HISTORY_KEY = 'cozykin_video_call_records_v1';

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function appendAuditLog({ adminId, adminName, action, affectedRecord, details }) {
  const logs = readJson(AUDIT_LOGS_KEY, []);
  const entry = {
    logId: `AUD-${Date.now().toString().slice(-5)}`,
    adminId: adminId || 'adm-201',
    adminName: adminName || 'Administrator',
    action,
    affectedRecord: affectedRecord || 'System',
    details: details || '',
    timestamp: new Date().toISOString(),
  };
  localStorage.setItem(AUDIT_LOGS_KEY, JSON.stringify([entry, ...logs].slice(0, 200)));
  return entry;
}

export function getAuditLogs() {
  return readJson(AUDIT_LOGS_KEY, []);
}

export function getManagedUsers() {
  const stored = readJson(USERS_KEY, null);
  if (stored) return stored;
  const seed = [
    {
      id: 'usr-101',
      name: 'Aarav Sharma',
      email: 'user@cozykin.com',
      mobile: '9876543210',
      category: 'Employee',
      city: 'Bengaluru',
      dob: '2002-05-15',
      verifiedStatus: 'Verified',
      status: 'Active',
      joinedAt: '2026-11-10',
    },
    {
      id: 'USR-104',
      name: 'Rohan Verma',
      email: 'rohan.verma@example.com',
      mobile: '9876543222',
      category: 'Employee',
      city: 'Bengaluru',
      dob: '2002-02-18',
      verifiedStatus: 'Manual Review Required',
      status: 'Active',
      joinedAt: '2026-11-20',
    },
    {
      id: 'USR-108',
      name: 'Ananya Iyer',
      email: 'ananya.iyer@example.com',
      mobile: '9876543233',
      category: 'Student',
      city: 'Pune',
      dob: '2004-08-12',
      verifiedStatus: 'Verified',
      status: 'Active',
      joinedAt: '2026-12-01',
    },
  ];
  localStorage.setItem(USERS_KEY, JSON.stringify(seed));
  return seed;
}

export function updateManagedUser(userId, updates, adminActor) {
  const users = getManagedUsers();
  const next = users.map((u) => (u.id === userId ? { ...u, ...updates } : u));
  localStorage.setItem(USERS_KEY, JSON.stringify(next));
  appendAuditLog({
    adminId: adminActor?.id,
    adminName: adminActor?.name,
    action: updates.status ? `User ${updates.status}` : 'User Profile Updated',
    affectedRecord: userId,
    details: JSON.stringify(updates),
  });
  return next;
}

export function getCategories() {
  const stored = readJson(CATEGORIES_KEY, null);
  if (stored)
    return stored.map((category) => {
      if (category.minAge !== 18 || category.maxAge !== 30 || !/^CAT-[1-5]$/.test(category.id))
        return category;
      return {
        ...category,
        maxAge: 40,
        rules: category.rules?.replace(/Standard 18–\d+ eligibility/, 'Standard 18–40 eligibility'),
      };
    });
  const seed = [
    {
      id: 'CAT-1',
      name: 'Student',
      minAge: 18,
      maxAge: 40,
      eligible: true,
      rules: 'Valid student ID required',
    },
    {
      id: 'CAT-2',
      name: 'Employee',
      minAge: 18,
      maxAge: 40,
      eligible: true,
      rules: 'Employment verification recommended',
    },
    {
      id: 'CAT-3',
      name: 'Fresh Graduate',
      minAge: 18,
      maxAge: 40,
      eligible: true,
      rules: 'Standard 18–40 eligibility',
    },
    {
      id: 'CAT-4',
      name: 'Self-Employed',
      minAge: 18,
      maxAge: 40,
      eligible: true,
      rules: 'Standard 18–40 eligibility',
    },
    {
      id: 'CAT-5',
      name: 'Other',
      minAge: 18,
      maxAge: 40,
      eligible: true,
      rules: 'Case-by-case verification',
    },
  ];
  localStorage.setItem(CATEGORIES_KEY, JSON.stringify(seed));
  return seed;
}

export function saveCategoryUpdate(catId, updates, adminActor) {
  const list = getCategories().map((c) => (c.id === catId ? { ...c, ...updates } : c));
  localStorage.setItem(CATEGORIES_KEY, JSON.stringify(list));
  appendAuditLog({
    adminId: adminActor?.id,
    adminName: adminActor?.name,
    action: 'Category Updated',
    affectedRecord: catId,
    details: JSON.stringify(updates),
  });
  return list;
}

export function adminAddRoom(roomInput, adminActor) {
  const rooms = getRoomsInventory();
  const nextId = Math.max(0, ...rooms.map((r) => Number(r.id) || 0)) + 1;
  const newRoom = {
    id: nextId,
    roomCode: roomInput.roomCode || `RM-${100 + nextId}`,
    title: roomInput.title,
    location: roomInput.location,
    city: roomInput.city || roomInput.location.split(',')[0].trim(),
    area: roomInput.area || '',
    nearLandmark: roomInput.nearLandmark || 'City Center',
    rent: Number(roomInput.rent),
    deposit: Number(roomInput.deposit || Number(roomInput.rent) * 2),
    electricityCharges: roomInput.electricityCharges || 'As per meter',
    waterCharges: roomInput.waterCharges || 'Included',
    internetCharges: roomInput.internetCharges || 'Included',
    capacity: Number(roomInput.capacity || 2),
    availableBeds: Number(roomInput.availableBeds ?? roomInput.capacity ?? 2),
    expectedAvailability: 'Available Now',
    type: roomInput.type || 'Shared Room',
    apartmentSize: '2BHK',
    furnishing: roomInput.furnishing || 'Furnished',
    sharingOption: roomInput.type || 'Shared Room',
    facilities: ['Wi-Fi', '24/7 Security'],
    houseRules: ['No smoking indoors'],
    currentOccupants: [],
    verifiedStatus: 'Listing Verified',
    availableFrom: 'Immediate',
    description: roomInput.description || 'Managed Cozykin Stays accommodation.',
    image:
      'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80',
    photos: [
      'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80',
    ],
  };
  const next = [newRoom, ...rooms];
  localStorage.setItem(ROOMS_INVENTORY_KEY, JSON.stringify(next));
  appendAuditLog({
    adminId: adminActor?.id,
    adminName: adminActor?.name,
    action: 'Room Created',
    affectedRecord: newRoom.roomCode,
    details: `${newRoom.title} (₹${newRoom.rent}/mo)`,
  });
  return next;
}

export function adminUpdateRoom(roomId, updates, adminActor) {
  const rooms = getRoomsInventory().map((r) => (r.id === roomId ? { ...r, ...updates } : r));
  localStorage.setItem(ROOMS_INVENTORY_KEY, JSON.stringify(rooms));
  appendAuditLog({
    adminId: adminActor?.id,
    adminName: adminActor?.name,
    action: 'Room Updated',
    affectedRecord: String(roomId),
    details: JSON.stringify(updates),
  });
  return rooms;
}

export function adminDeleteRoom(roomId, adminActor) {
  const bookings = getAllBookingsForAdmin();
  const hasActive = bookings.some(
    (b) =>
      String(b.roomId) === String(roomId) &&
      (b.bookingStatus === 'Pending Admin Approval' ||
        b.bookingStatus === 'Booking Confirmed' ||
        b.bookingStatus === 'Checked In')
  );
  if (hasActive) {
    throw new Error('Cannot delete room with active bookings or memberships.');
  }
  const rooms = getRoomsInventory().filter((r) => r.id !== roomId);
  localStorage.setItem(ROOMS_INVENTORY_KEY, JSON.stringify(rooms));
  appendAuditLog({
    adminId: adminActor?.id,
    adminName: adminActor?.name,
    action: 'Room Deleted',
    affectedRecord: String(roomId),
    details: 'Eligible vacant room removed.',
  });
  return rooms;
}

export function getComplaints() {
  const stored = readJson(COMPLAINTS_KEY, null);
  if (stored) return stored;
  const seed = [
    {
      id: 'CMP-101',
      userId: 'usr-101',
      userName: 'Aarav Sharma',
      category: 'Maintenance',
      description: 'Wi-Fi router speed drops in the evening.',
      status: 'Pending',
      assignedTo: 'Support Admin',
      resolutionRemarks: '',
      submittedAt: new Date().toISOString(),
    },
  ];
  localStorage.setItem(COMPLAINTS_KEY, JSON.stringify(seed));
  return seed;
}

export function updateComplaint(id, updates, adminActor) {
  const list = getComplaints().map((c) => (c.id === id ? { ...c, ...updates } : c));
  localStorage.setItem(COMPLAINTS_KEY, JSON.stringify(list));
  appendAuditLog({
    adminId: adminActor?.id,
    adminName: adminActor?.name,
    action: 'Complaint Updated',
    affectedRecord: id,
    details: JSON.stringify(updates),
  });
  return list;
}

export function getSystemSettings() {
  const defaults = {
    minAgeEligibility: 18,
    maxAgeEligibility: 40,
    noticePeriodDays: 30,
    maxFaceRetries: 3,
    requireCompletedStayForReview: true,
    rentReminderDaysBefore: 5,
    replacementRequiresMutualConfirm: true,
  };
  const settings = { ...defaults, ...readJson(SETTINGS_KEY, {}) };
  if (
    settings.minAgeEligibility === 18 &&
    settings.maxAgeEligibility === 30 &&
    !settings.agePolicyVersion
  ) {
    settings.maxAgeEligibility = 40;
  }
  return { ...settings, agePolicyVersion: 2 };
}

export function saveSystemSettings(settings, adminActor) {
  if (Number(settings.minAgeEligibility) < 18 || Number(settings.maxAgeEligibility) > 40) {
    throw new Error('Invalid age eligibility bounds.');
  }
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  appendAuditLog({
    adminId: adminActor?.id,
    adminName: adminActor?.name,
    action: 'Settings Updated',
    affectedRecord: 'System Settings',
    details: `Age ${settings.minAgeEligibility}–${settings.maxAgeEligibility}, Notice ${settings.noticePeriodDays}d`,
  });
  return settings;
}

export function getAdminAccounts() {
  const stored = readJson(ADMINS_KEY, null);
  if (stored) return stored;
  const seed = [
    {
      id: 'adm-201',
      name: 'Priya Nair',
      email: 'admin@cozykin.com',
      role: 'Booking Admin',
      permissions: ['users', 'rooms', 'bookings', 'verifications'],
      active: true,
    },
    {
      id: 'sup-301',
      name: 'Vikram Mehta',
      email: 'superadmin@cozykin.com',
      role: 'Super Admin',
      permissions: ['all'],
      active: true,
    },
  ];
  localStorage.setItem(ADMINS_KEY, JSON.stringify(seed));
  return seed;
}

export function createAdminAccount(input, superAdminActor) {
  if (superAdminActor?.role !== 'superadmin') {
    throw new Error('Only Super Admin can create Admin accounts.');
  }
  const list = getAdminAccounts();
  if (list.some((a) => a.email.toLowerCase() === input.email.toLowerCase())) {
    throw new Error('An admin with this email already exists.');
  }
  const newAdmin = {
    id: `adm-${Date.now().toString().slice(-4)}`,
    name: input.name.trim(),
    email: input.email.trim(),
    role: input.role || 'Support Admin',
    permissions: input.permissions || ['support'],
    active: true,
  };
  const next = [newAdmin, ...list];
  localStorage.setItem(ADMINS_KEY, JSON.stringify(next));
  appendAuditLog({
    adminId: superAdminActor.id,
    adminName: superAdminActor.name,
    action: 'Admin Account Created',
    affectedRecord: newAdmin.id,
    details: `${newAdmin.name} (${newAdmin.role})`,
  });
  return next;
}

export function toggleAdminActive(adminId, superAdminActor) {
  if (superAdminActor?.role !== 'superadmin') {
    throw new Error('Only Super Admin can activate or deactivate Admin accounts.');
  }
  const next = getAdminAccounts().map((a) => (a.id === adminId ? { ...a, active: !a.active } : a));
  localStorage.setItem(ADMINS_KEY, JSON.stringify(next));
  appendAuditLog({
    adminId: superAdminActor.id,
    adminName: superAdminActor.name,
    action: 'Admin Status Toggled',
    affectedRecord: adminId,
    details: 'Toggled active status',
  });
  return next;
}

export function getChatReportsAdmin() {
  return readJson(CHAT_REPORTS_KEY, []);
}

export function resolveChatReport(reportId, status, adminActor) {
  const list = getChatReportsAdmin().map((r) =>
    r.id === reportId ? { ...r, moderationStatus: status } : r
  );
  localStorage.setItem(CHAT_REPORTS_KEY, JSON.stringify(list));
  appendAuditLog({
    adminId: adminActor?.id,
    adminName: adminActor?.name,
    action: 'Chat Report Moderated',
    affectedRecord: reportId,
    details: `Status: ${status}`,
  });
  return list;
}

export function getVideoCallRecordsAdmin() {
  return readJson(CALL_HISTORY_KEY, []);
}

export function getDynamicDashboardOverview() {
  const users = getManagedUsers();
  const rooms = getRoomsInventory();
  const bookings = getAllBookingsForAdmin();
  const checkIns = getUserCheckIns();
  const leaves = getAllLeaveRequestsForAdmin();
  const emergencyLeaves = getAllEmergencyRequestsForAdmin();
  const replacements = getAllReplacementWorkflowsForAdmin();
  const checkOuts = getAllCheckOutRequestsForAdmin();
  const reviews = getAllReviews();
  const verifications = getAdminVerificationRecords();
  const complaints = getComplaints();
  const matchRequests = getMatchRequests();

  const totalRevenue = checkOuts
    .filter((c) => c.status === 'Completed')
    .reduce((sum, c) => sum + Number(c.finalRent || 0), 0);

  const pendingPayments = bookings
    .filter((b) => b.depositDetails?.paymentStatus === 'Deposit Due')
    .reduce((sum, b) => sum + Number(b.depositDetails?.advanceDeposit || 0), 0);

  return {
    totalRegisteredUsers: users.length,
    totalStudents: users.filter((u) => u.category === 'Student').length,
    totalEmployees: users.filter((u) => u.category === 'Employee').length,
    totalVerifiedUsers: users.filter((u) => u.verifiedStatus === 'Verified').length,
    pendingVerifications: verifications.filter(
      (v) => v.overallStatus === 'Pending' || v.overallStatus === 'Manual Review Required'
    ).length,
    totalRooms: rooms.length,
    availableRooms: rooms.filter((r) => r.availableBeds > 0).length,
    occupiedRooms: rooms.filter((r) => r.availableBeds === 0).length,
    totalBookings: bookings.length,
    activeMemberships: checkIns.filter((c) => c.checkInStatus === 'Checked In').length,
    pendingLeaveRequests: leaves.filter((l) => l.status === 'Pending Admin Approval').length,
    emergencyLeaveRequests: emergencyLeaves.length,
    pendingReplacementRequests: replacements.filter((r) => r.adminStatus === 'Pending').length,
    completedCheckOuts: checkOuts.filter((c) => c.status === 'Completed').length,
    totalRevenue,
    pendingPayments,
    totalReviews: reviews.length,
    pendingComplaints: complaints.filter((c) => c.status === 'Pending').length,
    totalMatchRequests: matchRequests.length,
    recentBookings: bookings.slice(0, 5),
    recentUsers: users.slice(0, 5),
  };
}

export function triggerRentReminderNotification(userId, roomNumber, amount, date) {
  return dispatchNotification({
    type: 'Rent Reminder',
    targetRole: 'user',
    targetUserId: userId,
    variables: { roomNumber, amount, date },
    actionTab: 'my-room',
  });
}
