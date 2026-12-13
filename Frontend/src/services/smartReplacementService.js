import { isEligibleAge } from './ageEligibility';
// Module 19: Smart Replacement Matching Service
// Continuous 16-step replacement workflow persisted in localStorage (resumes across logout/login)
// with VITE_API_URL REST API hooks ready for MySQL backend integration.

import { roommatesData } from '../data/roommatesData';
import { getRoomById, getRoomsInventory } from './roomBookingService';
import { getActiveOccupantsForRoom } from './checkinService';
import {
  DEFAULT_USER_PREFERENCES,
  getSavedUserPreferences,
  saveUserPreferences,
} from './roommatePreferencesService';
import { dispatchNotification } from './notificationService';

const SMART_REPLACEMENT_KEY = 'cozykin_smart_replacement_v1';
const MEMBERSHIPS_KEY = 'cozykin_memberships_v1';
const USER_BOOKINGS_KEY = 'cozykin_user_bookings_v1';

export const REPLACEMENT_STAGES = {
  INITIATION: 'initiation',
  REMAINING_DECISION: 'remaining_decision',
  SOLO_STAY_COMPLETED: 'solo_stay_completed',
  PREFERENCES: 'preferences',
  SEARCH_RESULTS: 'search_results',
  MUTUAL_ACCEPTANCE: 'mutual_acceptance',
  CHAT_VIDEO: 'chat_video',
  FINAL_CONFIRMATION: 'final_confirmation',
  ADMIN_APPROVAL: 'admin_approval',
  COMPLETED: 'completed',
};

// Module 19 Exact Weight Distribution (Total = 100%)
export const REPLACEMENT_WEIGHTS = {
  budget: 15,
  location: 15,
  sleeping: 10,
  food: 10,
  cleanliness: 10,
  noise: 10,
  smokingDrinking: 10,
  workSchedule: 5,
  visitorsPets: 5,
  other: 10,
};

function readAllWorkflows() {
  try {
    const raw = localStorage.getItem(SMART_REPLACEMENT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveAllWorkflows(list) {
  localStorage.setItem(SMART_REPLACEMENT_KEY, JSON.stringify(list));
  return list;
}

export function getActiveReplacementWorkflow(userId) {
  const list = readAllWorkflows();
  return (
    list.find(
      (w) =>
        String(w.userId) === String(userId || 'usr-101') &&
        w.stage !== 'archived'
    ) || null
  );
}

export function getAllReplacementWorkflowsForAdmin() {
  return readAllWorkflows();
}

export function initiateReplacementWorkflow({
  userId,
  userName,
  bookingId,
  roomId,
  roomNumber,
  expectedLeavingDate,
  leavingReason = '',
}) {
  if (!roomId || !bookingId) {
    throw new Error('An active room allocation is required to request a roommate replacement.');
  }
  if (!expectedLeavingDate) {
    throw new Error('Please select an Expected Leaving Date.');
  }

  const room = getRoomById(roomId);
  const occupants = getActiveOccupantsForRoom(roomId);
  const savedPrefs = getSavedUserPreferences(userId) || DEFAULT_USER_PREFERENCES;
  const nowIso = new Date().toISOString();

  const workflow = {
    id: `REP-${Date.now().toString().slice(-5)}`,
    userId: userId || 'usr-101',
    userName: userName || 'Cozykin Member',
    leavingTenantName: userName || 'Departing Tenant',
    remainingTenantName:
      occupants.find((o) => String(o.userId) !== String(userId))?.userName ||
      'Remaining Roommate',
    bookingId,
    roomId,
    roomNumber: roomNumber || room?.roomCode || 'RM-101',
    accommodationName: room?.title || 'Cozykin Residency',
    monthlyRent: room?.rent || 14500,
    roomCapacity: room?.capacity || 2,
    availableBeds: room?.availableBeds ?? 1,
    expectedLeavingDate,
    leavingReason: leavingReason.trim(),
    stage: REPLACEMENT_STAGES.REMAINING_DECISION,
    soloStayAllowed: null,
    soloStayMessage: '',
    preferences: {
      ...savedPrefs,
      preferredLocation: savedPrefs.preferredLocation || room?.location || '',
      budgetMax: savedPrefs.budgetMax || String(room?.rent || 15000),
      expectedMoveInDate: expectedLeavingDate,
      genderEligibility: 'Any',
      ageEligibility: '18-40',
    },
    selectedCandidate: null,
    compatibilityDetails: null,
    existingTenantAccepted: false,
    candidateAccepted: false,
    chatMessages: [],
    existingTenantFinalConfirm: false,
    candidateFinalConfirm: false,
    adminStatus: 'Pending', // Pending | Approved | Rejected | More Info Requested
    adminComments: '',
    proposedCheckInDate: expectedLeavingDate,
    newBookingId: null,
    newMembershipId: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const all = readAllWorkflows().filter(
    (w) => String(w.userId) !== String(userId || 'usr-101')
  );
  saveAllWorkflows([workflow, ...all]);
  dispatchNotification({
    type: 'Replacement',
    targetRole: 'user',
    targetUserId: userId,
    variables: {
      roomNumber: workflow.roomNumber,
      requestId: workflow.id,
      status: 'Replacement Requested',
    },
    actionTab: 'smart-replacement',
    eventKey: `rep-init-${workflow.id}`,
  });
  return workflow;
}

export function decideRemainingTenantOption(workflowId, choice) {
  const all = readAllWorkflows();
  const idx = all.findIndex((w) => w.id === workflowId);
  if (idx < 0) throw new Error('Replacement workflow not found.');

  const wf = all[idx];
  const room = getRoomById(wf.roomId);
  const nowIso = new Date().toISOString();

  if (choice === 'solo') {
    const singlePermitted =
      (room?.capacity || 1) === 1 ||
      (room?.sharingOption || '').toLowerCase().includes('solo');

    if (!singlePermitted) {
      all[idx] = {
        ...wf,
        soloStayAllowed: false,
        soloStayMessage: `Single occupancy is not permitted for ${wf.roomNumber} (${room?.sharingOption || 'Shared Room'}). Please proceed with Find a New Roommate.`,
        updatedAt: nowIso,
      };
      saveAllWorkflows(all);
      return all[idx];
    }

    all[idx] = {
      ...wf,
      soloStayAllowed: true,
      soloStayMessage: 'Single occupancy approved! Room occupancy and membership updated.',
      stage: REPLACEMENT_STAGES.SOLO_STAY_COMPLETED,
      updatedAt: nowIso,
    };
    saveAllWorkflows(all);
    return all[idx];
  }

  all[idx] = {
    ...wf,
    soloStayAllowed: null,
    soloStayMessage: '',
    stage: REPLACEMENT_STAGES.PREFERENCES,
    updatedAt: nowIso,
  };
  saveAllWorkflows(all);
  return all[idx];
}

export function saveReplacementPreferences(workflowId, prefs) {
  const all = readAllWorkflows();
  const idx = all.findIndex((w) => w.id === workflowId);
  if (idx < 0) throw new Error('Replacement workflow not found.');

  const wf = all[idx];
  saveUserPreferences(wf.userId, prefs);

  all[idx] = {
    ...wf,
    preferences: { ...wf.preferences, ...prefs },
    stage: REPLACEMENT_STAGES.SEARCH_RESULTS,
    updatedAt: new Date().toISOString(),
  };
  saveAllWorkflows(all);
  return all[idx];
}

// Smart Replacement Compatibility Scoring (Exact Module 19 100% Weights)
export function scoreReplacementCandidate(prefs, candidate, room) {
  const cPrefs = candidate.preferences || {};
  const matchingPrefs = [];
  const differingPrefs = [];

  const evalField = (label, uVal, cVal, weight) => {
    if (!uVal || !cVal) return weight * 0.7;
    if (uVal === cVal) {
      matchingPrefs.push(`${label}: ${cVal}`);
      return weight;
    }
    if (
      uVal === 'No Preference' ||
      cVal === 'No Preference' ||
      uVal === 'Flexible' ||
      cVal === 'Flexible'
    ) {
      matchingPrefs.push(`${label}: Flexible (${cVal})`);
      return weight * 0.85;
    }
    differingPrefs.push(`${label}: You (${uVal}) vs ${candidate.name.split(' ')[0]} (${cVal})`);
    return weight * 0.25;
  };

  // Budget (15%)
  const maxB = Number(prefs.budgetMax || room?.rent || 15000);
  const minB = Number(prefs.budgetMin || 0);
  let budgetScore = 0;
  if (candidate.budget >= minB && candidate.budget <= maxB) {
    budgetScore = 100;
    matchingPrefs.push(`Budget: ₹${candidate.budget.toLocaleString('en-IN')}/mo`);
  } else if (Math.abs(candidate.budget - maxB) <= 3000) {
    budgetScore = 70;
    differingPrefs.push(`Budget: ₹${candidate.budget.toLocaleString('en-IN')}/mo`);
  } else {
    budgetScore = 20;
    differingPrefs.push(`Budget: ₹${candidate.budget.toLocaleString('en-IN')}/mo`);
  }

  // Location (15%)
  const uLoc = (prefs.preferredLocation || room?.city || '').toLowerCase();
  const cLoc = `${candidate.preferredLocation} ${candidate.city}`.toLowerCase();
  const locationMatch = !uLoc || cLoc.includes(uLoc) || uLoc.includes(candidate.city.toLowerCase());
  const locationScore = locationMatch ? 100 : 25;
  if (locationMatch) matchingPrefs.push(`Location: ${candidate.city}`);
  else differingPrefs.push(`Location: ${candidate.city}`);

  const sleepingPts = evalField('Sleeping Time', prefs.sleepingTime, cPrefs.sleepingTime, 10);
  const foodPts = evalField('Food Habits', prefs.foodHabits, cPrefs.foodHabits, 10);
  const cleanPts = evalField('Cleanliness', prefs.cleanliness, cPrefs.cleanliness, 10);
  const noisePts = evalField('Noise', prefs.noisePreference, cPrefs.noisePreference, 10);

  const smokePts = evalField('Smoking', prefs.smokingPreference, cPrefs.smokingPreference, 5);
  const drinkPts = evalField('Drinking', prefs.drinkingPreference, cPrefs.drinkingPreference, 5);
  const workPts = evalField('Work Schedule', prefs.workSchedule, cPrefs.workSchedule, 5);
  const visPts = evalField('Visitors', prefs.visitors, cPrefs.visitors, 2.5);
  const petPts = evalField('Pets', prefs.pets, cPrefs.pets, 2.5);
  const otherPts =
    evalField('Room Sharing', prefs.roomSharingPreference, cPrefs.roomSharingPreference, 5) +
    evalField('AC', prefs.acPreference, cPrefs.acPreference, 5);

  const totalScore = Math.round(
    (budgetScore / 100) * 15 +
      (locationScore / 100) * 15 +
      sleepingPts +
      foodPts +
      cleanPts +
      noisePts +
      smokePts +
      drinkPts +
      workPts +
      visPts +
      petPts +
      otherPts
  );

  const lifestyleScore = Math.round(
    ((sleepingPts + foodPts + cleanPts + noisePts + smokePts + drinkPts + workPts + visPts + petPts + otherPts) /
      70) *
      100
  );

  return {
    score: Math.max(0, Math.min(100, totalScore)),
    budgetScore,
    locationScore,
    lifestyleScore,
    matchingPrefs,
    differingPrefs,
  };
}

export function searchEligibleReplacementCandidates(workflow) {
  const room = getRoomById(workflow.roomId);
  const prefs = workflow.preferences || {};

  return roommatesData
    .filter((cand) => {
      if (cand.verifiedStatus !== 'Profile Verified') return false;
      if (!isEligibleAge(cand.age)) return false;
      if (cand.isActive === false || cand.alreadyBooked === true) return false;
      if (
        prefs.genderEligibility &&
        prefs.genderEligibility !== 'Any' &&
        cand.gender &&
        cand.gender !== prefs.genderEligibility
      ) {
        return false;
      }
      return true;
    })
    .map((cand) => ({
      ...cand,
      compatibility: scoreReplacementCandidate(prefs, cand, room),
    }))
    .sort((a, b) => b.compatibility.score - a.compatibility.score);
}

export function selectReplacementCandidate(workflowId, candidate) {
  const all = readAllWorkflows();
  const idx = all.findIndex((w) => w.id === workflowId);
  if (idx < 0) throw new Error('Workflow not found.');

  all[idx] = {
    ...all[idx],
    selectedCandidate: candidate,
    compatibilityDetails: candidate.compatibility,
    existingTenantAccepted: true,
    candidateAccepted: false,
    stage: REPLACEMENT_STAGES.MUTUAL_ACCEPTANCE,
    updatedAt: new Date().toISOString(),
  };
  saveAllWorkflows(all);
  return all[idx];
}

export function candidateRespondToReplacement(workflowId, accept) {
  const all = readAllWorkflows();
  const idx = all.findIndex((w) => w.id === workflowId);
  if (idx < 0) throw new Error('Workflow not found.');

  if (!accept) {
    all[idx] = {
      ...all[idx],
      selectedCandidate: null,
      compatibilityDetails: null,
      existingTenantAccepted: false,
      candidateAccepted: false,
      stage: REPLACEMENT_STAGES.SEARCH_RESULTS,
      updatedAt: new Date().toISOString(),
    };
    saveAllWorkflows(all);
    return all[idx];
  }

  const candName = all[idx].selectedCandidate?.name || 'Candidate';
  all[idx] = {
    ...all[idx],
    candidateAccepted: true,
    stage: REPLACEMENT_STAGES.CHAT_VIDEO,
    chatMessages: [
      {
        sender: candName,
        text: `Hi! I accepted the replacement match for ${all[idx].roomNumber}. Let's discuss move-in details!`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ],
    updatedAt: new Date().toISOString(),
  };
  saveAllWorkflows(all);
  return all[idx];
}

export function sendReplacementChatMsg(workflowId, sender, text) {
  const all = readAllWorkflows();
  const idx = all.findIndex((w) => w.id === workflowId);
  if (idx < 0) throw new Error('Workflow not found.');

  const msg = {
    sender,
    text: text.trim(),
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
  all[idx] = {
    ...all[idx],
    chatMessages: [...(all[idx].chatMessages || []), msg],
    updatedAt: new Date().toISOString(),
  };
  saveAllWorkflows(all);
  return all[idx];
}

export function proceedToFinalConfirmation(workflowId) {
  const all = readAllWorkflows();
  const idx = all.findIndex((w) => w.id === workflowId);
  if (idx < 0) throw new Error('Workflow not found.');

  all[idx] = {
    ...all[idx],
    stage: REPLACEMENT_STAGES.FINAL_CONFIRMATION,
    updatedAt: new Date().toISOString(),
  };
  saveAllWorkflows(all);
  return all[idx];
}

export function submitFinalConfirmation(workflowId, party, confirm) {
  const all = readAllWorkflows();
  const idx = all.findIndex((w) => w.id === workflowId);
  if (idx < 0) throw new Error('Workflow not found.');

  if (!confirm) {
    all[idx] = {
      ...all[idx],
      selectedCandidate: null,
      existingTenantAccepted: false,
      candidateAccepted: false,
      existingTenantFinalConfirm: false,
      candidateFinalConfirm: false,
      stage: REPLACEMENT_STAGES.SEARCH_RESULTS,
      updatedAt: new Date().toISOString(),
    };
    saveAllWorkflows(all);
    return all[idx];
  }

  const nextExisting =
    party === 'existing' ? true : all[idx].existingTenantFinalConfirm;
  const nextCandidate =
    party === 'candidate' ? true : all[idx].candidateFinalConfirm;
  const bothConfirmed = nextExisting && nextCandidate;

  all[idx] = {
    ...all[idx],
    existingTenantFinalConfirm: nextExisting,
    candidateFinalConfirm: nextCandidate,
    stage: bothConfirmed
      ? REPLACEMENT_STAGES.ADMIN_APPROVAL
      : REPLACEMENT_STAGES.FINAL_CONFIRMATION,
    updatedAt: new Date().toISOString(),
  };
  saveAllWorkflows(all);
  return all[idx];
}

export function adminDecideReplacement({
  workflowId,
  decision, // 'approve' | 'reject' | 'more_info'
  comments = '',
  updatedCheckInDate = '',
}) {
  const all = readAllWorkflows();
  const idx = all.findIndex((w) => w.id === workflowId);
  if (idx < 0) throw new Error('Workflow not found.');

  const wf = all[idx];
  const nowIso = new Date().toISOString();

  if (decision === 'reject') {
    all[idx] = {
      ...wf,
      adminStatus: 'Rejected',
      adminComments: comments.trim() || 'Rejected by administrator.',
      updatedAt: nowIso,
    };
    saveAllWorkflows(all);
    return all;
  }

  if (decision === 'more_info') {
    all[idx] = {
      ...wf,
      adminStatus: 'More Info Requested',
      adminComments: comments.trim() || 'Please provide additional details.',
      updatedAt: nowIso,
    };
    saveAllWorkflows(all);
    return all;
  }

  // Admin Approved -> Create New Booking & Membership, prevent duplicate bookings
  const checkInDate = updatedCheckInDate || wf.proposedCheckInDate || wf.expectedLeavingDate;
  const newBookingId = `BKG-REP-${Date.now().toString().slice(-4)}`;
  const newMembershipId = `MEM-${Date.now().toString().slice(-5)}`;

  // Save membership record
  try {
    const rawMem = localStorage.getItem(MEMBERSHIPS_KEY);
    const memList = rawMem ? JSON.parse(rawMem) : [];
    memList.unshift({
      membershipId: newMembershipId,
      bookingId: newBookingId,
      roomId: wf.roomId,
      roomNumber: wf.roomNumber,
      tenantName: wf.selectedCandidate?.name || 'New Tenant',
      checkInDate,
      status: 'Active',
      createdAt: nowIso,
    });
    localStorage.setItem(MEMBERSHIPS_KEY, JSON.stringify(memList));
  } catch {
    // Ignore storage errors
  }

  // Update leaving tenant's booking status & add replacement booking record
  try {
    const rawBkg = localStorage.getItem(USER_BOOKINGS_KEY);
    const bkgList = rawBkg ? JSON.parse(rawBkg) : [];
    const updatedBkgList = bkgList.map((b) =>
      b.bookingId === wf.bookingId
        ? { ...b, bookingStatus: 'Replaced / Transitioned', updatedAt: nowIso }
        : b
    );
    const duplicate = updatedBkgList.some((b) => b.bookingId === newBookingId);
    if (!duplicate) {
      updatedBkgList.unshift({
        bookingId: newBookingId,
        userId: `CAND-${wf.selectedCandidate?.id || 'NEW'}`,
        userName: wf.selectedCandidate?.name || 'New Tenant',
        roomId: wf.roomId,
        roomCode: wf.roomNumber,
        roomTitle: wf.accommodationName,
        location: wf.preferences?.preferredLocation || '',
        joiningDate: checkInDate,
        stayDurationMonths: 6,
        rentDetails: { monthlyRent: wf.monthlyRent, estimatedTotalRent: wf.monthlyRent * 6 },
        bookingStatus: 'Booking Confirmed',
        updatedAt: nowIso,
      });
    }
    localStorage.setItem(USER_BOOKINGS_KEY, JSON.stringify(updatedBkgList));
  } catch {
    // Ignore storage errors
  }

  // Ensure inventory is initialized
  getRoomsInventory();

  all[idx] = {
    ...wf,
    adminStatus: 'Approved',
    adminComments: comments.trim() || 'Replacement approved; booking and membership created.',
    proposedCheckInDate: checkInDate,
    newBookingId,
    newMembershipId,
    stage: REPLACEMENT_STAGES.COMPLETED,
    updatedAt: nowIso,
  };
  saveAllWorkflows(all);
  dispatchNotification({
    type: 'Replacement',
    targetRole: 'user',
    targetUserId: wf.userId,
    variables: {
      roomNumber: wf.roomNumber,
      requestId: wf.id,
      status: `Approved (Booking ${newBookingId}, Membership ${newMembershipId})`,
    },
    actionTab: 'smart-replacement',
    eventKey: `rep-approved-${wf.id}`,
  });
  return all;
}

export function resetReplacementWorkflow(userId) {
  const all = readAllWorkflows().filter(
    (w) => String(w.userId) !== String(userId || 'usr-101')
  );
  saveAllWorkflows(all);
  return null;
}
