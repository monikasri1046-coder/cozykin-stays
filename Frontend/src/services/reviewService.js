// Module 22: Review & Feedback Service
// Enforces completed Module 20 check-out eligibility, 1 review per completed stay,
// review reporting & admin moderation, and public average rating calculation.

import { getUserStayHistory } from './checkoutService';
import { dispatchNotification } from './notificationService';

const REVIEWS_KEY = 'cozykin_reviews_v1';
const REVIEW_REPORTS_KEY = 'cozykin_review_reports_v1';

export const MAX_FEEDBACK_CHARS = 600;

export const REPORT_REVIEW_REASONS = [
  'Inappropriate or Abusive Language',
  'Misleading or False Information',
  'Spam or Promotional Content',
  'Privacy Violation',
  'Other',
];

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function getAllReviews() {
  return readJson(REVIEWS_KEY, []);
}

export function getUserReviews(userId) {
  return getAllReviews().filter((r) => String(r.userId) === String(userId || 'usr-101'));
}

export function getEligibleStaysForReview(userId) {
  const history = getUserStayHistory(userId);
  const existingReviews = getUserReviews(userId);
  const reviewedBookingIds = new Set(existingReviews.map((r) => r.bookingId));

  return history.filter(
    (stay) =>
      stay.checkoutStatus === 'Completed' && !reviewedBookingIds.has(stay.bookingId)
  );
}

export function submitStayReview({ userId, userName, stay, ratings, feedbackText }) {
  if (!stay || stay.checkoutStatus !== 'Completed') {
    throw new Error('Only completed stays (Module 20 Check-out Completed) can be reviewed.');
  }
  if (String(stay.userId) !== String(userId || 'usr-101')) {
    throw new Error('Unauthorized: You can only review your own completed bookings.');
  }

  const all = getAllReviews();
  if (all.some((r) => r.bookingId === stay.bookingId)) {
    throw new Error('Duplicate review prevented: You have already reviewed this stay.');
  }

  const { cleanliness, communication, responsibility, overall } = ratings || {};
  if (!cleanliness || !communication || !responsibility || !overall) {
    throw new Error('Please provide 1–5 star ratings for all four categories.');
  }

  const trimmed = (feedbackText || '').trim();
  if (!trimmed) {
    throw new Error('Written feedback cannot be empty.');
  }
  if (trimmed.length > MAX_FEEDBACK_CHARS) {
    throw new Error(`Written feedback must be ${MAX_FEEDBACK_CHARS} characters or less.`);
  }

  const nowIso = new Date().toISOString();
  const newReview = {
    reviewId: `REV-${Date.now().toString().slice(-5)}`,
    userId: userId || 'usr-101',
    userName: userName || 'Cozykin Member',
    bookingId: stay.bookingId,
    roomNumber: stay.roomNumber,
    accommodationName: stay.accommodationName,
    stayDuration: stay.totalStayDuration,
    checkOutDate: stay.checkOutDate,
    ratings: {
      cleanliness: Number(cleanliness),
      communication: Number(communication),
      responsibility: Number(responsibility),
      overall: Number(overall),
    },
    feedbackText: trimmed,
    status: 'Approved', // Approved | Rejected | Removed
    reported: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  localStorage.setItem(REVIEWS_KEY, JSON.stringify([newReview, ...all]));

  dispatchNotification({
    type: 'Review Confirmation',
    targetRole: 'user',
    targetUserId: userId,
    variables: { roomNumber: stay.roomNumber, bookingId: stay.bookingId },
    actionTab: 'reviews',
    eventKey: `review-confirm-${stay.bookingId}`,
  });

  dispatchNotification({
    type: 'Announcement',
    targetRole: 'admin',
    variables: {
      title: `New Stay Review — ${stay.roomNumber}`,
      message: `${newReview.userName} rated ${stay.roomNumber} (${overall}/5).`,
    },
    actionTab: 'review-management',
  });

  return getUserReviews(userId);
}

export function reportReview({ reviewId, reporterId, reason, explanation = '' }) {
  if (!reason) throw new Error('Please select a report reason.');

  const all = getAllReviews();
  const idx = all.findIndex((r) => r.reviewId === reviewId);
  if (idx < 0) throw new Error('Review not found.');

  const reports = readJson(REVIEW_REPORTS_KEY, []);
  const newReport = {
    reportId: `REVRPT-${Date.now().toString().slice(-5)}`,
    reviewId,
    reporterId: reporterId || 'usr-101',
    reason,
    explanation: explanation.trim(),
    createdAt: new Date().toISOString(),
  };

  localStorage.setItem(REVIEW_REPORTS_KEY, JSON.stringify([newReport, ...reports]));
  all[idx] = { ...all[idx], reported: true, updatedAt: new Date().toISOString() };
  localStorage.setItem(REVIEWS_KEY, JSON.stringify(all));
  return newReport;
}

export function getAllReviewReports() {
  return readJson(REVIEW_REPORTS_KEY, []);
}

export function adminModerateReview(reviewId, decision) {
  const all = getAllReviews();
  const idx = all.findIndex((r) => r.reviewId === reviewId);
  if (idx < 0) throw new Error('Review not found.');

  all[idx] = {
    ...all[idx],
    status: decision, // 'Approved' | 'Rejected' | 'Removed'
    reported: decision === 'Approved' ? false : all[idx].reported,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(REVIEWS_KEY, JSON.stringify(all));
  return all;
}

export function getAccommodationRatings(roomNumber) {
  const approved = getAllReviews().filter(
    (r) => r.roomNumber === roomNumber && r.status === 'Approved'
  );
  if (approved.length === 0) {
    return {
      count: 0,
      cleanliness: 0,
      communication: 0,
      responsibility: 0,
      overall: 0,
      reviews: [],
    };
  }

  const avg = (key) =>
    Number(
      (
        approved.reduce((sum, r) => sum + Number(r.ratings?.[key] || 0), 0) / approved.length
      ).toFixed(1)
    );

  return {
    count: approved.length,
    cleanliness: avg('cleanliness'),
    communication: avg('communication'),
    responsibility: avg('responsibility'),
    overall: avg('overall'),
    reviews: approved,
  };
}
