// Module 21: Notification Management Service
// Supports Email, SMS, and Push channels, reusable templates, user preferences,
// delivery status tracking, retry logic, and deduplication.

const NOTIFICATIONS_KEY = 'cozykin_notifications_v1';
const PREFS_KEY_PREFIX = 'cozykin_notif_prefs_';
const LOGS_KEY = 'cozykin_notif_logs_v1';
const TEMPLATES_KEY = 'cozykin_notif_templates_v1';

export const DELIVERY_STATUS = {
  PENDING: 'Pending',
  PROCESSING: 'Processing',
  SENT: 'Sent',
  DELIVERED: 'Delivered',
  READ: 'Read',
  FAILED: 'Failed',
};

export const DEFAULT_TEMPLATES = {
  'Registration Confirmation': {
    type: 'Registration Confirmation',
    category: 'Registration',
    relatedModule: 'Registration',
    channels: ['email', 'push'],
    securityCritical: false,
    title: 'Welcome to Cozykin Stays!',
    body: 'Hi {{studentName}}, your Cozykin Stays registration has been received.',
  },
  OTP: {
    type: 'OTP',
    category: 'Security',
    relatedModule: 'OTP Verification',
    channels: ['email', 'sms'],
    securityCritical: true,
    title: 'Verification Code Issued',
    body: 'A 6-digit verification code was issued for your {{channel}} verification. Never share OTPs with anyone.',
  },
  'Verification Status': {
    type: 'Verification Status',
    category: 'Verification',
    relatedModule: 'Identity & Face Verification',
    channels: ['email', 'push'],
    securityCritical: true,
    title: 'Verification Status Updated',
    body: 'Your identity & face verification status is now: {{status}}.',
  },
  'Match Request': {
    type: 'Match Request',
    category: 'Matching',
    relatedModule: 'Match Request',
    channels: ['email', 'push'],
    securityCritical: false,
    title: 'New Match Request',
    body: '{{studentName}} sent you a roommate match request ({{score}}% Match).',
  },
  'New Match': {
    type: 'New Match',
    category: 'Matching',
    relatedModule: 'Match Request',
    channels: ['email', 'sms', 'push'],
    securityCritical: false,
    title: 'Mutual Match Confirmed!',
    body: 'You and {{studentName}} confirmed a mutual roommate match. Chat is now unlocked.',
  },
  'Chat Message': {
    type: 'Chat Message',
    category: 'Chat',
    relatedModule: 'Chat System',
    channels: ['push'],
    securityCritical: false,
    title: 'New Chat Message',
    body: 'New message from {{studentName}} in your roommate chat.',
  },
  'Video Call': {
    type: 'Video Call',
    category: 'Video Call',
    relatedModule: 'Video Calling',
    channels: ['push'],
    securityCritical: false,
    title: 'Incoming Video Call',
    body: '{{studentName}} initiated a video call with you.',
  },
  Booking: {
    type: 'Booking',
    category: 'Booking',
    relatedModule: 'Booking Management',
    channels: ['email', 'sms', 'push'],
    securityCritical: false,
    title: 'Booking Update — {{bookingId}}',
    body: 'Room {{roomNumber}} booking status: {{status}}.',
  },
  'Normal Leave Request': {
    type: 'Normal Leave Request',
    category: 'Leave',
    relatedModule: 'Normal Leave',
    channels: ['email', 'push'],
    securityCritical: false,
    title: 'Normal Leave Request — {{roomNumber}}',
    body: 'Leave request {{requestId}} status updated to {{status}}.',
  },
  'Emergency Leave': {
    type: 'Emergency Leave',
    category: 'Emergency Leave',
    relatedModule: 'Emergency Leave',
    channels: ['email', 'sms', 'push'],
    securityCritical: false,
    title: 'Emergency Leave — {{roomNumber}}',
    body: 'Emergency request {{requestId}} status: {{status}}.',
  },
  Replacement: {
    type: 'Replacement',
    category: 'Replacement',
    relatedModule: 'Smart Replacement',
    channels: ['email', 'push'],
    securityCritical: false,
    title: 'Replacement Update — {{roomNumber}}',
    body: 'Smart Replacement {{requestId}} update: {{status}}.',
  },
  'Check-in': {
    type: 'Check-in',
    category: 'Check-in',
    relatedModule: 'Check-in Management',
    channels: ['email', 'sms', 'push'],
    securityCritical: false,
    title: 'Check-in Confirmed — {{roomNumber}}',
    body: 'Your check-in for {{roomNumber}} ({{bed}}) is confirmed for {{date}}.',
  },
  'Check-out': {
    type: 'Check-out',
    category: 'Check-out',
    relatedModule: 'Check-out Management',
    channels: ['email', 'sms', 'push'],
    securityCritical: false,
    title: 'Check-out Update — {{roomNumber}}',
    body: 'Check-out {{requestId}} status: {{status}}. Refundable deposit: ₹{{amount}}.',
  },
  'Rent Reminder': {
    type: 'Rent Reminder',
    category: 'Payment',
    relatedModule: 'My Room',
    channels: ['email', 'sms', 'push'],
    securityCritical: false,
    title: 'Rent Reminder',
    body: 'Your monthly rent of ₹{{amount}} for {{roomNumber}} is due on {{date}}.',
  },
  'Review Reminder': {
    type: 'Review Reminder',
    category: 'Review',
    relatedModule: 'Review & Feedback',
    channels: ['email', 'push'],
    securityCritical: false,
    title: 'Share Your Stay Review — {{roomNumber}}',
    body: 'Your check-out for {{roomNumber}} (Booking {{bookingId}}) is complete. Please rate your stay and share feedback.',
  },
  'Review Confirmation': {
    type: 'Review Confirmation',
    category: 'Review',
    relatedModule: 'Review & Feedback',
    channels: ['email', 'push'],
    securityCritical: false,
    title: 'Review Submitted — {{roomNumber}}',
    body: 'Thank you for submitting your review for {{roomNumber}} (Booking {{bookingId}}).',
  },
  Announcement: {
    type: 'Announcement',
    category: 'System',
    relatedModule: 'Admin Announcement',
    channels: ['email', 'push'],
    securityCritical: false,
    title: '{{title}}',
    body: '{{message}}',
  },
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function getTemplatesAdmin() {
  const stored = readJson(TEMPLATES_KEY, null);
  if (!stored) {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(DEFAULT_TEMPLATES));
    return DEFAULT_TEMPLATES;
  }
  return { ...DEFAULT_TEMPLATES, ...stored };
}

export function updateTemplateAdmin(type, updates) {
  const current = getTemplatesAdmin();
  const next = {
    ...current,
    [type]: {
      ...current[type],
      ...updates,
    },
  };
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(next));
  return next;
}

export function getNotificationPreferences(userId) {
  const key = `${PREFS_KEY_PREFIX}${userId || 'usr-101'}`;
  const defaults = {
    emailEnabled: true,
    smsEnabled: true,
    pushEnabled: true,
    rentReminders: true,
    matchAlerts: true,
    chatAlerts: true,
  };
  return { ...defaults, ...readJson(key, {}) };
}

export function saveNotificationPreferences(userId, prefs) {
  const key = `${PREFS_KEY_PREFIX}${userId || 'usr-101'}`;
  localStorage.setItem(key, JSON.stringify(prefs));
  return prefs;
}

function interpolate(str, vars = {}) {
  return String(str || '').replace(/\{\{(\w+)\}\}/g, (_, k) =>
    vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''
  );
}

export function dispatchNotification({
  type,
  targetRole = 'user',
  targetUserId = null,
  variables = {},
  actionTab = 'dashboard-home',
  eventKey = '',
  forceFail = false,
}) {
  const templates = getTemplatesAdmin();
  const tpl = templates[type] || DEFAULT_TEMPLATES.Announcement;
  const existing = readJson(NOTIFICATIONS_KEY, []);

  // Prevent duplicate notifications for the same eventKey
  if (eventKey && existing.some((n) => n.eventKey === eventKey)) {
    return null;
  }

  const prefs = getNotificationPreferences(targetUserId);
  const allowedChannels = tpl.securityCritical
    ? tpl.channels
    : tpl.channels.filter((ch) => {
        if (ch === 'email') return prefs.emailEnabled;
        if (ch === 'sms') return prefs.smsEnabled;
        if (ch === 'push') return prefs.pushEnabled;
        return true;
      });

  const effectiveChannels = allowedChannels.length > 0 ? allowedChannels : ['push'];
  const status = forceFail ? DELIVERY_STATUS.FAILED : DELIVERY_STATUS.SENT;

  const title = interpolate(tpl.title, variables);
  const message = interpolate(tpl.body, variables);
  const nowIso = new Date().toISOString();

  const notification = {
    id: `NTF-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
    type,
    category: tpl.category,
    relatedModule: tpl.relatedModule,
    targetRole,
    targetUserId,
    title,
    message,
    channels: effectiveChannels,
    status,
    read: false,
    actionTab,
    eventKey,
    createdAt: nowIso,
  };

  localStorage.setItem(
    NOTIFICATIONS_KEY,
    JSON.stringify([notification, ...existing].slice(0, 100))
  );

  // Record delivery logs per channel (never log raw OTPs)
  const logs = readJson(LOGS_KEY, []);
  const newLogs = effectiveChannels.map((ch) => ({
    logId: `LOG-${Date.now().toString().slice(-5)}-${ch}`,
    notificationId: notification.id,
    type,
    channel: ch.toUpperCase(),
    recipient: targetUserId || targetRole,
    status,
    timestamp: nowIso,
  }));
  localStorage.setItem(LOGS_KEY, JSON.stringify([...newLogs, ...logs].slice(0, 150)));

  return notification;
}

export function getUserNotifications(userId) {
  const list = readJson(NOTIFICATIONS_KEY, []);
  return list.filter(
    (n) =>
      n.targetRole === 'user' &&
      (!n.targetUserId || String(n.targetUserId) === String(userId || 'usr-101'))
  );
}

export function getUnreadCount(userId) {
  return getUserNotifications(userId).filter((n) => !n.read).length;
}

export function markNotificationRead(id) {
  const list = readJson(NOTIFICATIONS_KEY, []);
  const next = list.map((n) =>
    n.id === id ? { ...n, read: true, status: DELIVERY_STATUS.READ } : n
  );
  localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(next));
  return next;
}

export function markAllNotificationsRead(userId) {
  const list = readJson(NOTIFICATIONS_KEY, []);
  const next = list.map((n) =>
    n.targetRole === 'user' &&
    (!n.targetUserId || String(n.targetUserId) === String(userId || 'usr-101'))
      ? { ...n, read: true, status: DELIVERY_STATUS.READ }
      : n
  );
  localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(next));
  return next;
}

export function deleteNotification(id) {
  const list = readJson(NOTIFICATIONS_KEY, []);
  const next = list.filter((n) => n.id !== id);
  localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(next));
  return next;
}

export function getAllNotificationsAdmin() {
  return readJson(NOTIFICATIONS_KEY, []);
}

export function getDeliveryLogsAdmin() {
  return readJson(LOGS_KEY, []);
}

export function retryFailedNotification(id) {
  const list = readJson(NOTIFICATIONS_KEY, []);
  const next = list.map((n) => (n.id === id ? { ...n, status: DELIVERY_STATUS.SENT } : n));
  localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(next));
  return next;
}

export function sendAnnouncementAdmin({
  targetUserId = null,
  title,
  message,
  channels = ['email', 'push'],
}) {
  if (!title?.trim() || !message?.trim()) {
    throw new Error('Announcement title and message are required.');
  }
  const templates = getTemplatesAdmin();
  templates.Announcement = {
    ...templates.Announcement,
    channels,
  };
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));

  return dispatchNotification({
    type: 'Announcement',
    targetRole: 'user',
    targetUserId: targetUserId || null,
    variables: { title: title.trim(), message: message.trim() },
    actionTab: 'notifications',
  });
}
