import { executeWrite, query } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

// Keep direct messages private. Only unaddressed alerts can be shared.
function audience(user) {
  if (user.role === 'user') return { where: 'n.user_id = :1', binds: [user.id] };
  const roles = user.role === 'superadmin' ? ['admin', 'superadmin'] : [user.role];
  const targets = roles.map((_, i) => ':' + (i + 2)).join(', ');
  return {
    where: `(n.user_id = :1 OR (n.user_id IS NULL AND n.target_role IN (${targets})))`,
    binds: [user.id, ...roles],
  };
}

export async function listNotifications(req, res) {
  const { where, binds } = audience(req.user);
  const rows = await query(
    `SELECT n.id, n.user_id, n.target_role, n.category, n.title, n.message, n.action_tab,
            n.event_key, n.created_at, n.updated_at,
            CASE WHEN s.read_at IS NOT NULL OR n.is_read=1 THEN 1 ELSE 0 END AS is_read,
            COUNT(CASE WHEN s.read_at IS NULL AND NVL(n.is_read,0)=0 THEN 1 END) OVER () AS unread_total
     FROM notifications n
     LEFT JOIN notification_state s ON s.notification_id=n.id AND s.user_id=:${binds.length + 1}
     WHERE ${where} AND s.dismissed_at IS NULL
     ORDER BY n.created_at DESC, n.id DESC FETCH FIRST 100 ROWS ONLY`,
    // node-oracledb's array binds follow SQL occurrence order.
    [req.user.id, ...binds]
  );
  const unreadCount = rows[0]?.unread_total ?? 0;
  const notifications = rows.map(({ unread_total, ...item }) => item);
  return sendSuccess(res, 200, 'Notifications retrieved.', { notifications, unreadCount });
}

async function updateState(user, id, dismiss = false) {
  const { where, binds } = audience(user);
  const filter = id ? ' AND n.id=:' + (binds.length + 2) : '';
  const sql = `MERGE INTO notification_state s
    USING (SELECT :recipient AS user_id, n.id AS notification_id
           FROM notifications n WHERE ${where}${filter}) src
    ON (s.user_id=src.user_id AND s.notification_id=src.notification_id)
    WHEN MATCHED THEN UPDATE SET ${dismiss ? 'dismissed_at=COALESCE(s.dismissed_at,CURRENT_TIMESTAMP)' : 'read_at=s.read_at'}
    WHEN NOT MATCHED THEN INSERT (user_id, notification_id, dismissed_at)
      VALUES (src.user_id, src.notification_id, ${dismiss ? 'CURRENT_TIMESTAMP' : 'NULL'})`;
  const params = [user.id, ...binds];
  if (id) params.push(id);
  let count;
  try {
    count = await executeWrite(sql, params);
  } catch (err) {
    // A second device may have inserted the same state between match and insert.
    if (err.errorNum !== 1) throw err;
    count = await executeWrite(sql, params);
  }
  if (id && !count) throw new AppError(404, 'Notification not found.');
}

export async function markNotificationRead(req, res) {
  await updateState(req.user, req.params.id);
  return sendSuccess(res, 200, 'Notification marked as read.');
}

export async function markAllRead(req, res) {
  await updateState(req.user);
  return sendSuccess(res, 200, 'All notifications marked as read.');
}

export async function deleteNotification(req, res) {
  await updateState(req.user, req.params.id, true);
  return sendSuccess(res, 200, 'Notification dismissed for this account.');
}
