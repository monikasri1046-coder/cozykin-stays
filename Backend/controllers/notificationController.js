import { query } from '../config/database.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function listNotifications(req, res) {
  const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
  const rows = isAdmin
    ? await query(
        "SELECT * FROM notifications WHERE user_id = :1 OR target_role = 'admin' ORDER BY created_at DESC FETCH FIRST 100 ROWS ONLY",
        [req.user.id]
      )
    : await query(
        'SELECT * FROM notifications WHERE user_id = :1 ORDER BY created_at DESC FETCH FIRST 100 ROWS ONLY',
        [req.user.id]
      );

  const unreadCount = rows.filter((r) => !r.is_read).length;
  return sendSuccess(res, 200, 'Notifications retrieved.', { notifications: rows, unreadCount });
}

export async function markNotificationRead(req, res) {
  const { id } = req.params;
  await query('UPDATE notifications SET is_read = 1 WHERE id = :1 AND (user_id = :2 OR target_role = :3)', [
    id,
    req.user.id,
    req.user.role,
  ]);
  return sendSuccess(res, 200, 'Notification marked as read.');
}

export async function markAllRead(req, res) {
  await query('UPDATE notifications SET is_read = 1 WHERE user_id = :1 OR target_role = :2', [
    req.user.id,
    req.user.role,
  ]);
  return sendSuccess(res, 200, 'All notifications marked as read.');
}

export async function deleteNotification(req, res) {
  const { id } = req.params;
  await query('DELETE FROM notifications WHERE id = :1 AND (user_id = :2 OR target_role = :3)', [
    id,
    req.user.id,
    req.user.role,
  ]);
  return sendSuccess(res, 200, 'Notification deleted.');
}
