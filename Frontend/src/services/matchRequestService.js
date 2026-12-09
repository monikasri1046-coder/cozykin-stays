// Module 10: Match Request & Two-Way Mutual Match Management Service
// Supports localStorage state for frontend testing and REST API hooks via VITE_API_URL.

import { dispatchNotification } from './notificationService';
import { isApiEnabled, apiRequest } from './apiClient';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';
const MATCH_REQUESTS_KEY = 'cozykin_match_requests_v1';

export const MATCH_STATUS = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
};

export const MUTUAL_MATCH_STATUS = {
  PENDING: 'Pending',
  AWAITING_SENDER: 'Awaiting Sender Confirmation',
  CONFIRMED: 'Mutual Match Confirmed',
  REJECTED: 'Rejected',
};

function getSeedRequests(currentUserId, currentUserName) {
  const uid = currentUserId || 'usr-101';
  const uname = currentUserName || 'Aarav Sharma';
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const twoDaysAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString();

  return [
    {
      id: 'REQ-2001',
      senderId: 2,
      senderName: 'Sneha Kulkarni',
      senderAge: 22,
      senderCategory: 'Student',
      senderLocation: 'Viman Nagar / Kothrud, Pune',
      senderBudget: 10000,
      senderImage:
        'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=500&q=80',
      receiverId: uid,
      receiverName: uname,
      compatibilityPercentage: 86,
      senderAcceptanceStatus: MATCH_STATUS.PENDING,
      receiverAcceptanceStatus: MATCH_STATUS.PENDING,
      overallRequestStatus: MATCH_STATUS.PENDING,
      mutualMatchStatus: MUTUAL_MATCH_STATUS.PENDING,
      direction: 'Received',
      createdAt: yesterday,
      updatedAt: yesterday,
    },
    {
      id: 'REQ-2002',
      senderId: uid,
      senderName: uname,
      receiverId: 1,
      receiverName: 'Aarav Mehta',
      receiverAge: 24,
      receiverCategory: 'Employee',
      receiverLocation: 'Indiranagar / Koramangala, Bengaluru',
      receiverBudget: 15000,
      receiverImage:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=500&q=80',
      compatibilityPercentage: 91,
      senderAcceptanceStatus: MATCH_STATUS.PENDING,
      receiverAcceptanceStatus: MATCH_STATUS.ACCEPTED,
      overallRequestStatus: MATCH_STATUS.PENDING,
      mutualMatchStatus: MUTUAL_MATCH_STATUS.AWAITING_SENDER,
      direction: 'Sent',
      createdAt: twoDaysAgo,
      updatedAt: yesterday,
    },
  ];
}

export function getMatchRequests(currentUserId, currentUserName) {
  try {
    const raw = localStorage.getItem(MATCH_REQUESTS_KEY);
    if (!raw) {
      const seed = getSeedRequests(currentUserId, currentUserName);
      localStorage.setItem(MATCH_REQUESTS_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw);
  } catch {
    return getSeedRequests(currentUserId, currentUserName);
  }
}

function saveMatchRequests(list) {
  localStorage.setItem(MATCH_REQUESTS_KEY, JSON.stringify(list));
  return list;
}

export function findActiveRequestForCandidate(requests, candidateId) {
  return requests.find(
    (req) =>
      (req.receiverId === candidateId || req.senderId === candidateId) &&
      req.overallRequestStatus !== MATCH_STATUS.REJECTED
  );
}

export async function sendMatchInterest({
  senderId,
  senderName,
  candidate,
  compatibilityPercentage,
}) {
  if (compatibilityPercentage === null || compatibilityPercentage === undefined) {
    throw new Error('Compatibility percentage must be calculated before sending interest.');
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/matches/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        receiverId: candidate.id,
        compatibilityPercentage,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Unable to send roommate interest.');
    }
  }

  const list = getMatchRequests(senderId, senderName);
  const duplicate = list.find(
    (r) =>
      (r.receiverId === candidate.id || r.senderId === candidate.id) &&
      r.overallRequestStatus !== MATCH_STATUS.REJECTED
  );

  if (duplicate) {
    throw new Error('A match request already exists with this roommate.');
  }

  const nowIso = new Date().toISOString();
  const newReq = {
    id: `REQ-${Date.now().toString().slice(-5)}`,
    senderId: senderId || 'usr-101',
    senderName: senderName || 'Cozykin Member',
    receiverId: candidate.id,
    receiverName: candidate.name,
    receiverAge: candidate.age,
    receiverCategory: candidate.category || candidate.occupation,
    receiverLocation: candidate.preferredLocation,
    receiverBudget: candidate.budget,
    receiverImage: candidate.image,
    compatibilityPercentage,
    senderAcceptanceStatus: MATCH_STATUS.PENDING,
    receiverAcceptanceStatus: MATCH_STATUS.PENDING,
    overallRequestStatus: MATCH_STATUS.PENDING,
    mutualMatchStatus: MUTUAL_MATCH_STATUS.PENDING,
    direction: 'Sent',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  saveMatchRequests([newReq, ...list]);
  if (isApiEnabled()) {
    apiRequest('/api/roommates/requests', {
      method: 'POST',
      body: { receiverId: candidate.id },
    }).catch(() => {});
  }
  dispatchNotification({
    type: 'Match Request',
    targetRole: 'user',
    targetUserId: senderId,
    variables: { studentName: candidate.name, score: compatibilityPercentage },
    actionTab: 'matches-requests',
    eventKey: `match-req-${newReq.id}`,
  });
  return getMatchRequests(senderId, senderName);
}

export async function cancelMatchRequest(requestId, currentUserId, currentUserName) {
  if (API_BASE_URL) {
    await fetch(`${API_BASE_URL}/api/matches/${requestId}/cancel`, {
      method: 'POST',
      credentials: 'include',
    });
  }

  const list = getMatchRequests(currentUserId, currentUserName);
  const target = list.find((r) => r.id === requestId);
  if (!target) throw new Error('Request not found.');
  if (target.overallRequestStatus !== MATCH_STATUS.PENDING) {
    throw new Error('Only pending requests can be cancelled.');
  }

  const updated = list.filter((r) => r.id !== requestId);
  return saveMatchRequests(updated);
}

export async function respondToMatchRequest({
  requestId,
  decision, // 'accept' | 'reject'
  currentUserId,
  currentUserName,
}) {
  if (API_BASE_URL) {
    const endpoint =
      decision === 'accept'
        ? `/api/matches/${requestId}/accept`
        : `/api/matches/${requestId}/reject`;
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || 'Unable to update match request.');
    }
  }

  const list = getMatchRequests(currentUserId, currentUserName);
  const idx = list.findIndex((r) => r.id === requestId);
  if (idx < 0) throw new Error('Match request not found.');

  const req = list[idx];
  const nowIso = new Date().toISOString();

  if (decision === 'reject') {
    const rejectedReq = {
      ...req,
      senderAcceptanceStatus:
        req.direction === 'Sent' ? MATCH_STATUS.REJECTED : req.senderAcceptanceStatus,
      receiverAcceptanceStatus:
        req.direction === 'Received' ? MATCH_STATUS.REJECTED : req.receiverAcceptanceStatus,
      overallRequestStatus: MATCH_STATUS.REJECTED,
      mutualMatchStatus: MUTUAL_MATCH_STATUS.REJECTED,
      updatedAt: nowIso,
    };
    list[idx] = rejectedReq;
    return saveMatchRequests([...list]);
  }

  // Two-way acceptance logic
  let nextSenderAcc = req.senderAcceptanceStatus;
  let nextReceiverAcc = req.receiverAcceptanceStatus;

  if (req.direction === 'Received') {
    nextReceiverAcc = MATCH_STATUS.ACCEPTED;
  } else {
    nextSenderAcc = MATCH_STATUS.ACCEPTED;
  }

  const bothAccepted =
    nextSenderAcc === MATCH_STATUS.ACCEPTED && nextReceiverAcc === MATCH_STATUS.ACCEPTED;

  list[idx] = {
    ...req,
    senderAcceptanceStatus: nextSenderAcc,
    receiverAcceptanceStatus: nextReceiverAcc,
    overallRequestStatus: bothAccepted ? MATCH_STATUS.ACCEPTED : MATCH_STATUS.PENDING,
    mutualMatchStatus: bothAccepted
      ? MUTUAL_MATCH_STATUS.CONFIRMED
      : MUTUAL_MATCH_STATUS.AWAITING_SENDER,
    updatedAt: nowIso,
  };

  if (bothAccepted) {
    dispatchNotification({
      type: 'New Match',
      targetRole: 'user',
      targetUserId: currentUserId,
      variables: {
        studentName: req.direction === 'Sent' ? req.receiverName : req.senderName,
      },
      actionTab: 'messages-calls',
      eventKey: `mutual-match-${req.id}`,
    });
  }

  return saveMatchRequests([...list]);
}

export function hasConfirmedMutualMatch(requests) {
  return requests.some((r) => r.mutualMatchStatus === MUTUAL_MATCH_STATUS.CONFIRMED);
}
