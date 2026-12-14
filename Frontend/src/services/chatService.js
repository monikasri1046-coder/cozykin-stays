// Module 11: Chat System Service (Text, Image, Voice, Read Status, Block, Report)
// Persists chat history, block status, and reports in localStorage for frontend testing,
// and exposes REST API hooks via VITE_API_URL for backend MySQL integration.

import { MUTUAL_MATCH_STATUS } from './matchRequestService';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';
const CHAT_MESSAGES_KEY = 'cozykin_chat_messages_v1';
const CHAT_BLOCKS_KEY = 'cozykin_chat_blocks_v1';
const CHAT_REPORTS_KEY = 'cozykin_chat_reports_v1';

export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
];
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_VOICE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const REPORT_REASONS = [
  'Harassment or Abuse',
  'Fake Profile / Scam',
  'Inappropriate Content',
  'Spam or Unwanted Solicitation',
  'Other',
];

export function getConversationId(userIdA, userIdB) {
  const sorted = [String(userIdA || 'usr-101'), String(userIdB)].sort();
  return `CONV-${sorted[0]}-${sorted[1]}`;
}

export function getConfirmedConversations(matchRequests, currentUserId) {
  return matchRequests
    .filter((req) => req.mutualMatchStatus === MUTUAL_MATCH_STATUS.CONFIRMED)
    .map((req) => {
      const isSent = req.direction === 'Sent';
      const peerId = isSent ? req.receiverId : req.senderId;
      const peerName = isSent ? req.receiverName : req.senderName;
      const peerImage = isSent ? req.receiverImage : req.senderImage;
      const peerLocation = isSent ? req.receiverLocation : req.senderLocation;
      return {
        conversationId: getConversationId(currentUserId, peerId),
        matchRequestId: req.id,
        peerId,
        peerName,
        peerImage,
        peerLocation,
        compatibilityPercentage: req.compatibilityPercentage,
        online: Number(peerId) % 2 === 1, // Deterministic online indicator for demo
      };
    });
}

function readJsonStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function getMessagesForConversation(conversationId, peerName) {
  const store = readJsonStore(CHAT_MESSAGES_KEY, {});
  if (!store[conversationId]) {
    const now = Date.now();
    const seed = [
      {
        id: `MSG-${now - 3600000}`,
        conversationId,
        senderId: 'peer',
        senderName: peerName,
        type: 'text',
        content: `Hi! Glad we confirmed our mutual match. Looking forward to discussing room options!`,
        timestamp: new Date(now - 3600000).toISOString(),
        status: 'Read',
      },
    ];
    store[conversationId] = seed;
    localStorage.setItem(CHAT_MESSAGES_KEY, JSON.stringify(store));
  }
  return store[conversationId];
}

export function markConversationMessagesRead(conversationId, currentUserId) {
  const store = readJsonStore(CHAT_MESSAGES_KEY, {});
  const list = store[conversationId];
  if (!list) return [];

  let changed = false;
  const updated = list.map((msg) => {
    if (String(msg.senderId) !== String(currentUserId || 'usr-101') && msg.status !== 'Read') {
      changed = true;
      return { ...msg, status: 'Read' };
    }
    return msg;
  });

  if (changed) {
    store[conversationId] = updated;
    localStorage.setItem(CHAT_MESSAGES_KEY, JSON.stringify(store));
  }
  return updated;
}

export async function sendChatMessage({
  conversationId,
  senderId,
  receiverId,
  type = 'text',
  content,
  fileName = '',
}) {
  if (isConversationBlocked(conversationId)) {
    throw new Error('This conversation is blocked. No further messages can be sent.');
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/chat/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ conversationId, receiverId, type, content, fileName }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || 'Unable to send message.');
    }
  }

  const store = readJsonStore(CHAT_MESSAGES_KEY, {});
  const currentList = store[conversationId] || [];
  const newMsg = {
    id: `MSG-${Date.now()}`,
    conversationId,
    senderId: senderId || 'usr-101',
    receiverId,
    type,
    content,
    fileName,
    timestamp: new Date().toISOString(),
    status: 'Delivered',
  };

  const nextList = [...currentList, newMsg];
  store[conversationId] = nextList;
  localStorage.setItem(CHAT_MESSAGES_KEY, JSON.stringify(store));
  return nextList;
}

export function getBlockedConversations() {
  return readJsonStore(CHAT_BLOCKS_KEY, {});
}

export function isConversationBlocked(conversationId) {
  const blocks = getBlockedConversations();
  return Boolean(blocks[conversationId]);
}

export async function blockConversation({ conversationId, blockedBy, blockedUserId }) {
  if (API_BASE_URL) {
    await fetch(`${API_BASE_URL}/api/chat/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ conversationId, blockedUserId }),
    });
  }

  const blocks = getBlockedConversations();
  blocks[conversationId] = {
    blockedBy: blockedBy || 'usr-101',
    blockedUserId,
    blockedAt: new Date().toISOString(),
  };
  localStorage.setItem(CHAT_BLOCKS_KEY, JSON.stringify(blocks));
  return blocks;
}

export async function submitUserReport({
  reporterId,
  reportedUserId,
  reportedUserName,
  reason,
  description,
}) {
  if (!reason) {
    throw new Error('Please select a report reason.');
  }

  if (API_BASE_URL) {
    const response = await fetch(`${API_BASE_URL}/api/chat/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ reportedUserId, reason, description }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || 'Unable to submit report.');
    }
  }

  const reports = readJsonStore(CHAT_REPORTS_KEY, []);
  const newReport = {
    id: `RPT-${Date.now().toString().slice(-5)}`,
    reporterId: reporterId || 'usr-101',
    reportedUserId,
    reportedUserName,
    reason,
    description: (description || '').trim(),
    createdAt: new Date().toISOString(),
  };
  reports.unshift(newReport);
  localStorage.setItem(CHAT_REPORTS_KEY, JSON.stringify(reports));
  return newReport;
}
