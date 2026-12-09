import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { calculateCompatibilityReport } from '../utils/compatibility.js';
import { createNotification } from '../services/notificationService.js';

export async function findRoommates(req, res) {
  const [myPrefsRows, candidates] = await Promise.all([
    query('SELECT * FROM user_preferences WHERE user_id = :1 FETCH FIRST 1 ROWS ONLY', [req.user.id]),
    query(
      `SELECT u.id, u.full_name, u.dob, u.user_category, u.occupation_details, u.gender,
              u.city, u.locality, u.preferred_location AS user_pref_loc, u.profile_photo_path, u.verification_status,
              p.*
       FROM users u
       JOIN roles r ON u.role_id = r.id
       LEFT JOIN user_preferences p ON p.user_id = u.id
       WHERE u.id != :1
         AND u.verification_status = 'Verified'
         AND u.account_status = 'Active'
         AND r.name = 'user'
         AND u.id NOT IN (SELECT blocked_id FROM blocked_users WHERE blocker_id = :2)
         AND u.id NOT IN (SELECT blocker_id FROM blocked_users WHERE blocked_id = :3)`,
      [req.user.id, req.user.id, req.user.id]
    ),
  ]);

  const myPrefs = myPrefsRows[0] || {};
  const results = candidates
    .map((c) => {
      const compatibility = calculateCompatibilityReport(myPrefs, c);
      return {
        id: c.id,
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

export async function sendMatchRequest(req, res) {
  const { receiverId } = req.body;
  if (!receiverId || receiverId === req.user.id) {
    throw new AppError(400, 'Valid receiverId is required.');
  }

  const [myPrefsRows, targetRows] = await Promise.all([
    query('SELECT * FROM user_preferences WHERE user_id = :1 FETCH FIRST 1 ROWS ONLY', [req.user.id]),
    query(
      `SELECT u.id, u.full_name, u.verification_status, u.account_status, p.*
       FROM users u LEFT JOIN user_preferences p ON p.user_id = u.id
       WHERE u.id = :1 FETCH FIRST 1 ROWS ONLY`,
      [receiverId]
    ),
  ]);

  if (targetRows.length === 0 || targetRows[0].verification_status !== 'Verified' || targetRows[0].account_status !== 'Active') {
    throw new AppError(400, 'Target user is not eligible or verified for roommate matching.');
  }

  const report = calculateCompatibilityReport(myPrefsRows[0] || {}, targetRows[0]);
  if (!report.eligibleForRequest) {
    throw new AppError(400, 'Profiles do not meet the minimum compatibility eligibility criteria.');
  }

  const existing = await query(
    `SELECT id FROM match_requests
     WHERE ((sender_id = :1 AND receiver_id = :2) OR (sender_id = :3 AND receiver_id = :4))
       AND status NOT IN ('Rejected', 'Cancelled')
     FETCH FIRST 1 ROWS ONLY`,
    [req.user.id, receiverId, receiverId, req.user.id]
  );
  if (existing.length > 0) {
    throw new AppError(409, 'A roommate match request already exists between these users.');
  }

  const reqId = `MRQ-${uuidv4().slice(0, 8).toUpperCase()}`;
  await query(
    'INSERT INTO match_requests (id, sender_id, receiver_id, compatibility_score, status) VALUES (:1, :2, :3, :4, :5)',
    [reqId, req.user.id, receiverId, report.compatibilityPercentage, 'Pending']
  );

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

  const rows = await query('SELECT * FROM match_requests WHERE id = :1 FETCH FIRST 1 ROWS ONLY', [requestId]);
  if (rows.length === 0) throw new AppError(404, 'Match request not found.');
  const mr = rows[0];

  if (decision === 'Cancel') {
    if (mr.sender_id !== req.user.id) throw new AppError(403, 'Only the sender can cancel a pending request.');
    await query("UPDATE match_requests SET status = 'Cancelled' WHERE id = :1", [requestId]);
    return sendSuccess(res, 200, 'Match request cancelled.');
  }

  if (decision === 'Reject') {
    if (mr.receiver_id !== req.user.id && mr.sender_id !== req.user.id) {
      throw new AppError(403, 'Unauthorized.');
    }
    await query("UPDATE match_requests SET status = 'Rejected' WHERE id = :1", [requestId]);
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
    let nextStatus = mr.status;
    let matchId = null;

    await withTransaction(async (conn) => {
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
        await conn.execute("UPDATE match_requests SET status = 'ReceiverAccepted' WHERE id = :1", [requestId]);
      } else if (
        (req.user.id === mr.sender_id && mr.status === 'ReceiverAccepted') ||
        (req.user.id === mr.receiver_id && mr.status === 'ReceiverAccepted')
      ) {
        nextStatus = 'MutualConfirmed';
        await conn.execute("UPDATE match_requests SET status = 'MutualConfirmed' WHERE id = :1", [requestId]);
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
      title: nextStatus === 'MutualConfirmed' ? 'Mutual Match Confirmed!' : 'Match Request Accepted',
      message:
        nextStatus === 'MutualConfirmed'
          ? `Mutual match confirmed with ${req.user.name}! Chat is now unlocked.`
          : `${req.user.name} accepted your request. Please confirm mutual match to unlock chat.`,
      actionTab: nextStatus === 'MutualConfirmed' ? 'messages-calls' : 'matches-requests',
    });

    return sendSuccess(res, 200, `Match status updated to ${nextStatus}.`, { status: nextStatus, matchId });
  }

  throw new AppError(400, 'Invalid decision. Use Accept, Reject, or Cancel.');
}

export async function blockUser(req, res) {
  const { targetUserId, reason } = req.body;
  if (!targetUserId || targetUserId === req.user.id) throw new AppError(400, 'Valid targetUserId required.');

  await withTransaction(async (conn) => {
    await conn.execute(
      `MERGE INTO blocked_users bu
       USING (SELECT :1 AS blocker_id, :2 AS blocked_id FROM DUAL) src
       ON (bu.blocker_id = src.blocker_id AND bu.blocked_id = src.blocked_id)
       WHEN NOT MATCHED THEN
         INSERT (blocker_id, blocked_id, reason) VALUES (:3, :4, :5)`,
      [req.user.id, targetUserId, req.user.id, targetUserId, reason || null]
    );
    await conn.execute(
      `UPDATE roommate_matches SET status = 'Blocked'
       WHERE (user_one_id = :1 AND user_two_id = :2) OR (user_one_id = :3 AND user_two_id = :4)`,
      [req.user.id, targetUserId, targetUserId, req.user.id]
    );
  });

  return sendSuccess(res, 200, 'User blocked and active chat access revoked.');
}
