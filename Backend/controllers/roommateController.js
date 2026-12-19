import { requirePair, compatibleStays } from '../services/eligibility.js';
import { endConversation } from '../services/realtimeService.js';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction, executeWrite } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { calculateCompatibilityReport } from '../utils/compatibility.js';
import { createNotification } from '../services/notificationService.js';

export async function findRoommates(req, res) {
  const [myPrefsRows, candidates] = await Promise.all([
    query('SELECT * FROM user_preferences WHERE user_id = :1 FETCH FIRST 1 ROWS ONLY', [
      req.user.id,
    ]),
    query(
      `SELECT u.id AS profile_id, u.full_name, u.dob, u.user_category, u.occupation_details, u.gender,
              u.city, u.locality, u.preferred_location AS user_pref_loc, u.profile_photo_path, u.verification_status,
              p.*
       FROM users u
       JOIN roles r ON u.role_id = r.id
       LEFT JOIN user_preferences p ON p.user_id = u.id
       WHERE u.id != :1 AND ${compatibleStays} AND u.gender IN ('Male','Female','Other')
 AND u.gender=(SELECT gender FROM users WHERE id=:8)
         AND u.verification_status = 'Verified'
         AND u.account_status = 'Active'
         AND r.name = 'user'
         AND u.id NOT IN (SELECT blocked_id FROM blocked_users WHERE blocker_id = :2)
         AND u.id NOT IN (SELECT blocker_id FROM blocked_users WHERE blocked_id = :3)
         AND NOT EXISTS (SELECT 1 FROM roommate_matches m WHERE m.status='Active'
           AND ((m.user_one_id=u.id AND m.user_two_id=:4) OR (m.user_two_id=u.id AND m.user_one_id=:5)))
         AND NOT EXISTS (SELECT 1 FROM match_requests mr WHERE mr.status IN ('Pending','ReceiverAccepted','MutualConfirmed')
           AND ((mr.sender_id=u.id AND mr.receiver_id=:6) OR (mr.receiver_id=u.id AND mr.sender_id=:7)))`,
      Array(8).fill(req.user.id)
    ),
  ]);

  const myPrefs = myPrefsRows[0] || {};
  const results = candidates
    .map((c) => {
      const compatibility = calculateCompatibilityReport(myPrefs, c);
      return {
        id: c.profile_id,
        fullName: c.full_name,
        userCategory: c.user_category,
        occupationDetails: c.occupation_details,
        gender: c.gender,
        city: c.city,
        preferredLocation: c.preferred_location || c.user_pref_loc,
        profilePhotoPath: c.profile_photo_path,
        verified: c.verification_status === 'Verified',
        preferences: {
          minBudget: c.min_budget,
          maxBudget: c.max_budget,
          foodHabits: c.food_habits,
          smokingPreference: c.smoking_preference,
          drinkingPreference: c.drinking_preference,
          cleanliness: c.cleanliness,
          noisePreference: c.noise_preference,
          roomSharingPreference: c.room_sharing_preference,
        },
        ...compatibility,
      };
    })
    .sort((a, b) => b.compatibilityPercentage - a.compatibilityPercentage);

  return sendSuccess(res, 200, 'Compatible roommates retrieved.', results);
}

async function lockParticipants(conn, first, second) {
  // Serialize opposite-direction requests and blocks in the same order.
  for (const id of [first, second].sort()) {
    const [users] = await conn.execute('SELECT id FROM users WHERE id=:1 FOR UPDATE', [id]);
    if (!users.length) throw new AppError(404, 'Profile unavailable.');
  }
}

export async function sendMatchRequest(req, res) {
  const { receiverId } = req.body;
  if (!receiverId || receiverId === req.user.id) {
    throw new AppError(400, 'Valid receiverId is required.');
  }

  const [myPrefsRows, targetRows] = await Promise.all([
    query('SELECT * FROM user_preferences WHERE user_id = :1 FETCH FIRST 1 ROWS ONLY', [
      req.user.id,
    ]),
    query(
      `SELECT u.id, u.full_name, u.verification_status, u.account_status, p.*
       FROM users u JOIN roles r ON r.id=u.role_id AND r.name='user'
       LEFT JOIN user_preferences p ON p.user_id = u.id
       WHERE u.id = :1 AND u.gender IN ('Male','Female','Other') AND u.gender=(SELECT gender FROM users WHERE id=:2) AND ${compatibleStays} FETCH FIRST 1 ROWS ONLY`,
      [receiverId, req.user.id]
    ),
  ]);

  if (
    targetRows.length === 0 ||
    targetRows[0].verification_status !== 'Verified' ||
    targetRows[0].account_status !== 'Active'
  ) {
    throw new AppError(400, 'Target user is not eligible or verified for roommate matching.');
  }

  const report = calculateCompatibilityReport(myPrefsRows[0] || {}, targetRows[0]);
  if (!report.eligibleForRequest) {
    throw new AppError(400, 'Profiles do not meet the minimum compatibility eligibility criteria.');
  }

  const reqId = 'MRQ-' + uuidv4().slice(0, 8).toUpperCase();
  await withTransaction(async (conn) => {
    await requirePair(conn, req.user.id, receiverId);
    const pair = [req.user.id, receiverId, receiverId, req.user.id];
    const [blocks] = await conn.execute(
      'SELECT id FROM blocked_users WHERE (blocker_id=:1 AND blocked_id=:2) OR (blocker_id=:3 AND blocked_id=:4)',
      pair
    );
    if (blocks.length) throw new AppError(403, 'Profile unavailable.');
    const [matches] = await conn.execute(
      `SELECT id FROM roommate_matches WHERE status='Active'
      AND ((user_one_id=:1 AND user_two_id=:2) OR (user_one_id=:3 AND user_two_id=:4))`,
      pair
    );
    if (matches.length) throw new AppError(409, 'Already matched. Open Messages to chat.');
    const [existing] = await conn.execute(
      `SELECT id FROM match_requests
      WHERE ((sender_id=:1 AND receiver_id=:2) OR (sender_id=:3 AND receiver_id=:4))
      AND status NOT IN ('Rejected','Cancelled')`,
      pair
    );
    if (existing.length)
      throw new AppError(409, 'A roommate match request already exists between these users.');
    await conn.execute(
      'INSERT INTO match_requests (id, sender_id, receiver_id, compatibility_score, status) VALUES (:1, :2, :3, :4, :5)',
      [reqId, req.user.id, receiverId, report.compatibilityPercentage, 'Pending']
    );
  });

  await createNotification({
    userId: receiverId,
    targetRole: 'user',
    category: 'Matching',
    title: 'New Roommate Match Request',
    message: `${req.user.name} sent you a roommate interest request (${report.compatibilityPercentage}% compatibility).`,
    actionTab: 'matches-requests',
  });

  return sendSuccess(res, 201, 'Match request sent successfully.', {
    id: reqId,
    compatibilityScore: report.compatibilityPercentage,
    status: 'Pending',
  });
}

export async function listMyMatchRequests(req, res) {
  const rows = await query(
    `SELECT mr.*,
            s.full_name AS sender_name, s.profile_photo_path AS sender_photo,
            r.full_name AS receiver_name, r.profile_photo_path AS receiver_photo
     FROM match_requests mr
     JOIN users s ON mr.sender_id = s.id
     JOIN users r ON mr.receiver_id = r.id
     WHERE mr.sender_id = :1 OR mr.receiver_id = :2
     ORDER BY mr.created_at DESC`,
    [req.user.id, req.user.id]
  );
  return sendSuccess(res, 200, 'Match requests retrieved.', rows);
}

export async function respondToMatchRequest(req, res) {
  const { requestId } = req.params;
  const { decision } = req.body;

  const rows = await query('SELECT * FROM match_requests WHERE id = :1 FETCH FIRST 1 ROWS ONLY', [
    requestId,
  ]);
  if (rows.length === 0) throw new AppError(404, 'Match request not found.');
  const mr = rows[0];

  if (!['Pending', 'ReceiverAccepted'].includes(mr.status))
    throw new AppError(409, 'Request already closed.');
  if (decision === 'Cancel') {
    if (mr.sender_id !== req.user.id)
      throw new AppError(403, 'Only the sender can cancel a pending request.');
    const changed = await executeWrite(
      "UPDATE match_requests SET status = 'Cancelled' WHERE id = :1 AND status = :2",
      [requestId, mr.status]
    );
    if (!changed) throw new AppError(409, 'Request changed. Refresh and try again.');
    return sendSuccess(res, 200, 'Match request cancelled.');
  }

  if (decision === 'Reject') {
    if (mr.receiver_id !== req.user.id && mr.sender_id !== req.user.id) {
      throw new AppError(403, 'Unauthorized.');
    }
    const changed = await executeWrite(
      "UPDATE match_requests SET status = 'Rejected' WHERE id = :1 AND status = :2",
      [requestId, mr.status]
    );
    if (!changed) throw new AppError(409, 'Request changed. Refresh and try again.');
    await createNotification({
      userId: mr.sender_id === req.user.id ? mr.receiver_id : mr.sender_id,
      targetRole: 'user',
      category: 'Matching',
      title: 'Match Request Rejected',
      message: `${req.user.name} declined the roommate match request.`,
      actionTab: 'matches-requests',
    });
    return sendSuccess(res, 200, 'Match request rejected.');
  }

  if (decision === 'Accept') {
    if (!(
      (mr.status === 'Pending' && mr.receiver_id === req.user.id) ||
      (mr.status === 'ReceiverAccepted' && mr.sender_id === req.user.id)
    )) {
      throw new AppError(409, 'The other participant must accept next.');
    }
    let nextStatus = mr.status;
    let matchId = null;

    await withTransaction(async (conn) => {
      await requirePair(conn, mr.sender_id, mr.receiver_id);
      const [locked] = await conn.execute(
        'SELECT status FROM match_requests WHERE id=:1 FOR UPDATE',
        [requestId]
      );
      if (locked[0]?.status !== mr.status)
        throw new AppError(409, 'Request changed. Refresh and try again.');
      await conn.execute(
        `MERGE INTO match_acceptances ma
         USING (SELECT :1 AS match_request_id, :2 AS user_id FROM DUAL) src
         ON (ma.match_request_id = src.match_request_id AND ma.user_id = src.user_id)
         WHEN MATCHED THEN
           UPDATE SET decision = 'Accepted', decided_at = CURRENT_TIMESTAMP
         WHEN NOT MATCHED THEN
           INSERT (match_request_id, user_id, decision, decided_at)
           VALUES (:3, :4, 'Accepted', CURRENT_TIMESTAMP)`,
        [requestId, req.user.id, requestId, req.user.id]
      );

      if (req.user.id === mr.receiver_id && mr.status === 'Pending') {
        nextStatus = 'ReceiverAccepted';
        await conn.execute("UPDATE match_requests SET status = 'ReceiverAccepted' WHERE id = :1", [
          requestId,
        ]);
      } else if (
        (req.user.id === mr.sender_id && mr.status === 'ReceiverAccepted') ||
        (req.user.id === mr.receiver_id && mr.status === 'ReceiverAccepted')
      ) {
        nextStatus = 'MutualConfirmed';
        await conn.execute("UPDATE match_requests SET status = 'MutualConfirmed' WHERE id = :1", [
          requestId,
        ]);
        matchId = `MCH-${uuidv4().slice(0, 8).toUpperCase()}`;
        await conn.execute(
          "INSERT INTO roommate_matches (id, user_one_id, user_two_id, compatibility_score, status) VALUES (:1, :2, :3, :4, 'Active')",
          [matchId, mr.sender_id, mr.receiver_id, mr.compatibility_score]
        );
      }
    });

    const otherUserId = mr.sender_id === req.user.id ? mr.receiver_id : mr.sender_id;
    await createNotification({
      userId: otherUserId,
      targetRole: 'user',
      category: 'Matching',
      title:
        nextStatus === 'MutualConfirmed' ? 'Mutual Match Confirmed!' : 'Match Request Accepted',
      message:
        nextStatus === 'MutualConfirmed'
          ? `Mutual match confirmed with ${req.user.name}! Chat is now unlocked.`
          : `${req.user.name} accepted your request. Please confirm mutual match to unlock chat.`,
      actionTab: nextStatus === 'MutualConfirmed' ? 'messages-calls' : 'matches-requests',
    });

    return sendSuccess(res, 200, `Match status updated to ${nextStatus}.`, {
      status: nextStatus,
      matchId,
    });
  }

  throw new AppError(400, 'Invalid decision. Use Accept, Reject, or Cancel.');
}

export async function blockUser(req, res) {
  const { targetUserId, reason } = req.body;
  if (!targetUserId || targetUserId === req.user.id)
    throw new AppError(400, 'Valid targetUserId required.');

  await withTransaction(async (conn) => {
    await lockParticipants(conn, req.user.id, targetUserId);
    await conn.execute(
      `MERGE INTO blocked_users bu
       USING (SELECT :1 AS blocker_id, :2 AS blocked_id FROM DUAL) src
       ON (bu.blocker_id = src.blocker_id AND bu.blocked_id = src.blocked_id)
       WHEN NOT MATCHED THEN
         INSERT (blocker_id, blocked_id, reason) VALUES (:3, :4, :5)`,
      [req.user.id, targetUserId, req.user.id, targetUserId, reason || null]
    );
    await conn.execute(
      `UPDATE match_requests SET status='Cancelled' WHERE status IN ('Pending','ReceiverAccepted')
       AND ((sender_id=:1 AND receiver_id=:2) OR (sender_id=:3 AND receiver_id=:4))`,
      [req.user.id, targetUserId, targetUserId, req.user.id]
    );
    await conn.execute(
      `UPDATE roommate_matches SET status = 'Blocked'
       WHERE (user_one_id = :1 AND user_two_id = :2) OR (user_one_id = :3 AND user_two_id = :4)`,
      [req.user.id, targetUserId, targetUserId, req.user.id]
    );
  });

  endConversation(req.user.id, targetUserId);
  return sendSuccess(res, 200, 'User blocked and active chat access revoked.');
}
