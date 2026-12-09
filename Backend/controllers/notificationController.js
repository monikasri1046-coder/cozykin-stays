import { query } from '../config/database.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function listNotifications(req, res) {
  const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
  const rows = isAdmin
    ? await query(
        "SELECT * FROM notifications WHERE user_id = ? OR target_role = 'admin' ORDER BY created_at DESC LIMIT 100",
        [req.user.id]
      )
    : await query('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [req.user.id]);

  const unreadCount = rows.filter((r) => !r.is_read).length;
  return sendSuccess(res, 200, 'Notifications retrieved.', { notifications: rows, unreadCount });
}

export async function markNotificationRead(req, res) {
  const { id } = req.params;
  await query('UPDATE notifications SET is_read = TRUE WHERE id = ? AND (user_id = ? OR target_role = ?)', [
    id,
    req.user.id,
    req.user.role,
  ]);
  return sendSuccess(res, 200, 'Notification marked as read.');
}

export async function markAllRead(req, res) {
  await query('UPDATE notifications SET is_read = TRUE WHERE user_id = ? OR target_role = ?', [
    req.user.id,
    req.user.role,
  ]);
  return sendSuccess(res, 200, 'All notifications marked as read.');
}

export async function deleteNotification(req, res) {
  const { id } = req.params;
  await query('DELETE FROM notifications WHERE id = ? AND (user_id = ? OR target_role = ?)', [
    id,
    req.user.id,
    req.user.role,
  ]);
  return sendSuccess(res, 200, 'Notification deleted.');
}
