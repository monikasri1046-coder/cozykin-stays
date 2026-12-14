import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { createNotification } from '../services/notificationService.js';
import { recordAdminAction } from '../services/auditService.js';

export async function submitReview(req, res) {
  const {
    bookingId,
    cleanlinessRating,
    communicationRating,
    responsibilityRating,
    overallRating,
    writtenFeedback,
  } = req.body;

  if (!bookingId || !writtenFeedback || !writtenFeedback.trim()) {
    throw new AppError(400, 'bookingId and writtenFeedback are required.');
  }

  const bookings = await query(
    'SELECT id, room_id, status FROM bookings WHERE id = :1 AND user_id = :2 FETCH FIRST 1 ROWS ONLY',
    [bookingId, req.user.id]
  );
  if (bookings.length === 0) throw new AppError(404, 'Booking not found.');
  if (bookings[0].status !== 'Completed') {
    throw new AppError(403, 'Reviews are only permitted after completed check-out.');
  }

  if (
    ![cleanlinessRating, communicationRating, responsibilityRating, overallRating].every(
      (n) => Number.isInteger(n) && n >= 1 && n <= 5
    )
  ) {
    throw new AppError(400, 'All four ratings must be integers from 1 to 5.');
  }
  const existing = await query(
    'SELECT id FROM reviews WHERE booking_id = :1 FETCH FIRST 1 ROWS ONLY',
    [bookingId]
  );
  if (existing.length > 0) {
    throw new AppError(409, 'You have already submitted a review for this completed stay.');
  }

  const reviewId = `REV-${uuidv4().slice(0, 8).toUpperCase()}`;
  await query(
    `INSERT INTO reviews (id, user_id, room_id, booking_id, cleanliness_rating, communication_rating, responsibility_rating, overall_rating, written_feedback)
     VALUES (:1, :2, :3, :4, :5, :6, :7, :8, :9)`,
    [
      reviewId,
      req.user.id,
      bookings[0].room_id,
      bookingId,
      Number(cleanlinessRating || 5),
      Number(communicationRating || 5),
      Number(responsibilityRating || 5),
      Number(overallRating || 5),
      writtenFeedback.trim(),
    ]
  );

  await createNotification({
    targetRole: 'admin',
    category: 'Review',
    title: 'New Stay Review Submitted',
    message: `${req.user.name} submitted a review (${reviewId}) for booking ${bookingId}.`,
    actionTab: 'review-management',
  });

  return sendSuccess(res, 201, 'Review submitted successfully.', { id: reviewId });
}

export async function getRoomReviews(req, res) {
  const { roomId } = req.params;
  const reviews = await query(
    `SELECT rv.*, u.full_name AS author_name
     FROM reviews rv
     JOIN users u ON rv.user_id = u.id
     WHERE rv.room_id = :1 AND rv.moderation_status = 'Approved'
     ORDER BY rv.created_at DESC`,
    [roomId]
  );
  return sendSuccess(res, 200, 'Room reviews retrieved.', reviews);
}

export async function getMyReviews(req, res) {
  const rows = await query('SELECT * FROM reviews WHERE user_id = :1 ORDER BY created_at DESC', [
    req.user.id,
  ]);
  return sendSuccess(res, 200, 'User reviews retrieved.', rows);
}

export async function reportReview(req, res) {
  const { reviewId } = req.params;
  const { reason } = req.body;
  if (!reason) throw new AppError(400, 'Report reason is required.');

  await query(
    "UPDATE reviews SET moderation_status = 'Reported', report_reason = :1 WHERE id = :2",
    [reason, reviewId]
  );
  return sendSuccess(res, 200, 'Review reported for admin moderation.');
}

export async function adminModerateReview(req, res) {
  const { reviewId } = req.params;
  const { status } = req.body;
  if (!['Approved', 'Removed'].includes(status)) {
    throw new AppError(400, 'Status must be Approved or Removed.');
  }

  await query('UPDATE reviews SET moderation_status = :1, moderated_by = :2 WHERE id = :3', [
    status,
    req.user.id,
    reviewId,
  ]);
  await recordAdminAction({
    adminId: req.user.id,
    actionType: `Review ${status}`,
    targetType: 'reviews',
    targetId: reviewId,
  });

  return sendSuccess(res, 200, `Review marked as ${status}.`);
}

export async function submitComplaint(req, res) {
  const { reportedUserId = null, roomId = null, category, description } = req.body;
  if (!category || !description)
    throw new AppError(400, 'Complaint category and description are required.');

  const id = `CMP-${uuidv4().slice(0, 8).toUpperCase()}`;
  await query(
    'INSERT INTO complaints (id, reporter_id, reported_user_id, room_id, category, description) VALUES (:1, :2, :3, :4, :5, :6)',
    [id, req.user.id, reportedUserId, roomId, category, description]
  );
  await createNotification({
    targetRole: 'admin',
    category: 'Complaint',
    title: 'New Complaint Filed',
    message: `${req.user.name} filed complaint ${id} (${category}).`,
    actionTab: 'complaints',
  });
  return sendSuccess(res, 201, 'Complaint submitted.', { id });
}

export async function getMyComplaints(req, res) {
  const rows = await query(
    'SELECT * FROM complaints WHERE reporter_id = :1 ORDER BY created_at DESC',
    [req.user.id]
  );
  return sendSuccess(res, 200, 'Complaints retrieved.', rows);
}
