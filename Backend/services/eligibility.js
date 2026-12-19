import { AppError } from '../utils/apiResponse.js';

// SQL fragments receive internal aliases only. Confirmed bookings include pre-check-in stays.
export function roomRule(room, gender) {
  return `${gender} IN ('Male','Female','Other')
 AND NOT EXISTS (SELECT 1 FROM bookings occupied JOIN users resident ON resident.id=occupied.user_id
 WHERE occupied.room_id=${room} AND occupied.status IN ('Confirmed','Approved','Payment Pending')
 AND NVL(resident.gender,'Unknown')<>${gender})
 AND NOT EXISTS (SELECT 1 FROM room_memberships mem JOIN users member_user ON member_user.id=mem.user_id
 WHERE mem.room_id=${room} AND mem.status IN ('Active','LeavingPending','PendingCheckIn')
 AND NVL(member_user.gender,'Unknown')<>${gender})`;
}

// A legacy mixed room cannot be advertised through a resident profile.
export const compatibleStays = `NOT EXISTS (
 SELECT 1 FROM (
 SELECT user_id,room_id FROM bookings WHERE status IN ('Confirmed','Approved','Payment Pending')
 UNION ALL SELECT user_id,room_id FROM room_memberships WHERE status IN ('Active','PendingCheckIn','LeavingPending')
 ) stay WHERE stay.user_id=u.id AND NOT (${roomRule('stay.room_id', 'u.gender')})
)`;

export async function eligible(conn, userId, roomId) {
  const [rows] = await conn.execute(
    `SELECT r.id FROM rooms r CROSS JOIN users applicant
 WHERE r.id=:1 AND applicant.id=:2 AND ${roomRule('r.id', 'applicant.gender')}`,
    [roomId, userId]
  );
  return rows.length === 1;
}

export async function requireRoom(conn, userId, roomId) {
  if (!(await eligible(conn, userId, roomId)))
    throw new AppError(
      409,
      'Set your gender in Profile and select a room with residents of the same gender.'
    );
}

export async function requirePair(conn, first, second) {
  const [rows] = await conn.execute(
    `SELECT u.id,u.gender FROM users u WHERE u.id IN (:1,:2) AND ${compatibleStays} ORDER BY u.id FOR UPDATE OF u.id`,
    [first, second]
  );
  if (
    rows.length !== 2 ||
    !['Male', 'Female', 'Other'].includes(rows[0].gender) ||
    rows[0].gender !== rows[1].gender
  )
    throw new AppError(403, 'Roommates must have the same declared gender.');
}
