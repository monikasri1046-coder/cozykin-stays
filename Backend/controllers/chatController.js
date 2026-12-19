import { turnServers } from '../services/twilio.js';
export async function getIceServers(req, res) {
  await verifyActiveMatch(req.params.matchId, req.user.id);
  res.set('Cache-Control', 'no-store');
  let servers;
  try {
    servers = await turnServers();
  } catch {
    throw new AppError(503, 'Call relay unavailable. Please retry later.');
  }
  return sendSuccess(res, 200, 'Call servers retrieved.', servers);
}
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { createNotification } from '../services/notificationService.js';

export function hideMobileNumbers(text) {
  if (typeof text !== 'string') return text;
  // Covers Indian mobile numbers with optional country code and common separators.
  return text.replace(
    /(?<!\d)(?:(?:\+91|0091|91|0)[ .-]*)?[6-9](?:[ .-]*\d){9}(?!\d)/g,
    '[mobile number hidden]'
  );
}

async function verifyActiveMatch(matchId, userId) {
  const rows = await query(
    `SELECT * FROM roommate_matches
     WHERE id = :1 AND status = 'Active' AND (user_one_id = :2 OR user_two_id = :3) FETCH FIRST 1 ROWS ONLY`,
    [matchId, userId, userId]
  );
  if (rows.length === 0) {
    throw new AppError(403, 'Chat access is restricted to active mutually matched users.');
  }
  return rows[0];
}

export async function listConversations(req, res) {
  const rows = await query(
    `SELECT m.id AS match_id, m.compatibility_score, m.confirmed_at,
            CASE WHEN m.user_one_id = :1 THEN u2.id ELSE u1.id END AS partner_id,
            CASE WHEN m.user_one_id = :2 THEN u2.full_name ELSE u1.full_name END AS partner_name,
            CASE WHEN m.user_one_id = :3 THEN u2.profile_photo_path ELSE u1.profile_photo_path END AS partner_photo,
            (SELECT message_text FROM roommate_chats c WHERE c.match_id = m.id ORDER BY c.created_at DESC FETCH FIRST 1 ROWS ONLY) AS last_message
     FROM roommate_matches m
     JOIN users u1 ON m.user_one_id = u1.id
     JOIN users u2 ON m.user_two_id = u2.id
     WHERE m.status = 'Active' AND (m.user_one_id = :4 OR m.user_two_id = :5)
     ORDER BY m.confirmed_at DESC`,
    [req.user.id, req.user.id, req.user.id, req.user.id, req.user.id]
  );
  return sendSuccess(
    res,
    200,
    'Conversations retrieved.',
    rows.map((row) => ({
      ...row,
      last_message: hideMobileNumbers(row.last_message),
    }))
  );
}

export async function getMessages(req, res) {
  const { matchId } = req.params;
  await verifyActiveMatch(matchId, req.user.id);

  await query(
    'UPDATE roommate_chats SET is_read = 1 WHERE match_id = :1 AND receiver_id = :2 AND is_read = 0',
    [matchId, req.user.id]
  );

  const messages = await query(
    `SELECT id, match_id, sender_id, receiver_id, message_type, message_text,
            attachment_url, is_read, created_at, updated_at
     FROM roommate_chats WHERE match_id = :1 ORDER BY created_at ASC`,
    [matchId]
  );
  return sendSuccess(
    res,
    200,
    'Messages retrieved.',
    messages.map((message) => ({
      ...message,
      message_text: hideMobileNumbers(message.message_text),
    }))
  );
}

export async function sendMessage(req, res) {
  const { matchId } = req.params;
  const { messageType = 'text', messageText: originalText } = req.body;
  if (originalText != null && typeof originalText !== 'string') {
    throw new AppError(400, 'Message text must be a string.');
  }
  const messageText = hideMobileNumbers(originalText);
  const match = await verifyActiveMatch(matchId, req.user.id);

  const receiverId = match.user_one_id === req.user.id ? match.user_two_id : match.user_one_id;
  const attachmentUrl = req.file ? `/uploads/public/${req.file.filename}` : null;

  if (!messageText && !attachmentUrl) {
    throw new AppError(400, 'Message text or attachment is required.');
  }

  const msgId = `MSG-${uuidv4().slice(0, 8).toUpperCase()}`;
  await query(
    `INSERT INTO roommate_chats (id, match_id, sender_id, receiver_id, message_type, message_text, attachment_url)
     VALUES (:1, :2, :3, :4, :5, :6, :7)`,
    [msgId, matchId, req.user.id, receiverId, messageType, messageText || null, attachmentUrl]
  );

  await createNotification({
    userId: receiverId,
    targetRole: 'user',
    category: 'Chat',
    title: `New message from ${req.user.name}`,
    message: messageText ? messageText.slice(0, 80) : `Sent a ${messageType} attachment`,
    actionTab: 'messages-calls',
  });

  return sendSuccess(res, 201, 'Message sent.', {
    id: msgId,
    matchId,
    senderId: req.user.id,
    receiverId,
    messageType,
    messageText,
    attachmentUrl,
    createdAt: new Date().toISOString(),
  });
}
