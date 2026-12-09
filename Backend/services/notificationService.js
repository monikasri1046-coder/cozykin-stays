import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/database.js';
import { sendEmail, isEmailConfigured } from './emailService.js';

let ioInstance = null;

export function setSocketIo(io) {
  ioInstance = io;
}

export async function createNotification({
  userId = null,
  targetRole = 'user',
  category,
  title,
  message,
  actionTab = null,
  eventKey = null,
  emailTo = null,
}) {
  const id = `NTF-${uuidv4().slice(0, 8).toUpperCase()}`;

  if (eventKey) {
    const existing = await query(
      'SELECT id FROM notifications WHERE event_key = :1 FETCH FIRST 1 ROWS ONLY',
      [eventKey]
    );
    if (existing.length > 0) {
      return { deduplicated: true, id: existing[0].id };
    }
  }

  await query(
    `INSERT INTO notifications (id, user_id, target_role, category, title, message, action_tab, event_key)
     VALUES (:1, :2, :3, :4, :5, :6, :7, :8)`,
    [id, userId, targetRole, category, title, message, actionTab, eventKey]
  );

  const payload = {
    id,
    userId,
    targetRole,
    category,
    title,
    message,
    actionTab,
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  if (ioInstance) {
    if (userId) {
      ioInstance.to(`user:${userId}`).emit('notification:new', payload);
    } else {
      ioInstance.to(`role:${targetRole}`).emit('notification:new', payload);
    }
  }

  if (emailTo && isEmailConfigured()) {
    sendEmail({
      to: emailTo,
      subject: `Cozykin Stays: ${title}`,
      text: message,
    }).catch(() => {});
  }

  return payload;
}
