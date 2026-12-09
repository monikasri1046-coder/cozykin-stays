import React, { useState } from 'react';
import {
  Star,
  CheckCircle2,
  AlertCircle,
  Flag,
  Eye,
  X,
} from 'lucide-react';
import {
  MAX_FEEDBACK_CHARS,
  REPORT_REVIEW_REASONS,
  getAllReviews,
  getUserReviews,
  getEligibleStaysForReview,
  submitStayReview,
  reportReview,
} from '../../services/reviewService';
import './Reviews.css';

function StarRatingInput({ label, value, onChange }) {
  return (
    <div className="star-rating-field">
      <label>{label} *</label>
      <div className="star-buttons-row">
        {[1, 2, 3, 4, 5].map((num) => (
          <button
            key={num}
            type="button"
            className={`star-btn ${value >= num ? 'active' : ''}`}
            aria-label={`${label} ${num} stars`}
            onClick={() => onChange(num)}
          >
            <Star size={18} fill={value >= num ? 'currentColor' : 'none'} />
          </button>
        ))}
        <span className="star-value-label">{value ? `${value}/5` : 'Select'}</span>
      </div>
    </div>
  );
}

function ReviewFeedbackUser({ user }) {
  const [eligibleStays, setEligibleStays] = useState(() =>
    getEligibleStaysForReview(user?.id)
  );
  const [userReviews, setUserReviews] = useState(() => getUserReviews(user?.id));
  const [allApprovedReviews, setAllApprovedReviews] = useState(() =>
    getAllReviews().filter((r) => r.status === 'Approved')
  );

  const [selectedStay, setSelectedStay] = useState(null);
  const [ratings, setRatings] = useState({
    cleanliness: 0,
    communication: 0,
    responsibility: 0,
    overall: 0,
  });
  const [feedbackText, setFeedbackText] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Report modal state
  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [reportExplanation, setReportExplanation] = useState('');

  const refreshData = () => {
    setEligibleStays(getEligibleStaysForReview(user?.id));
    setUserReviews(getUserReviews(user?.id));
    setAllApprovedReviews(getAllReviews().filter((r) => r.status === 'Approved'));
  };

  const handleSubmitReview = (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      submitStayReview({
        userId: user?.id,
        userName: user?.name,
        stay: selectedStay,
        ratings,
        feedbackText,
      });
      refreshData();
      setSelectedStay(null);
      setRatings({ cleanliness: 0, communication: 0, responsibility: 0, overall: 0 });
      setFeedbackText('');
      setShowPreview(false);
      setFeedback({
        type: 'success',
        text: 'Review submitted successfully! Thank you for sharing your feedback.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleReportSubmit = (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      reportReview({
        reviewId: reportTarget.reviewId,
        reporterId: user?.id,
        reason: reportReason,
        explanation: reportExplanation,
      });
      refreshData();
      setReportTarget(null);
      setReportReason('');
      setReportExplanation('');
      setFeedback({
        type: 'success',
        text: 'Review reported to Admin Moderation for review.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="rev-wrap">
      {feedback.text && (
        <div
          className={feedback.type === 'success' ? 'contact-success' : 'pref-error-banner'}
          role="status"
        >
          {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Eligible Completed Stays (Pending Reviews) */}
      <div className="rev-card">
        <h3>Eligible Completed Stays — Pending Reviews ({eligibleStays.length})</h3>
        {eligibleStays.length === 0 ? (
          <p className="myroom-muted-note">
            No pending reviews. Only stays with <strong>Completed Check-out (Module 20)</strong>{' '}
            are eligible for review.
          </p>
        ) : (
          <div className="match-requests-list">
            {eligibleStays.map((stay) => (
              <div key={stay.bookingId} className="rev-stay-row">
                <div>
                  <strong>
                    {stay.accommodationName} &bull; {stay.roomNumber}
                  </strong>
                  <p className="rev-stay-meta">
                    Booking: <code>{stay.bookingId}</code> &bull; Duration:{' '}
                    {stay.totalStayDuration} &bull; Check-out: {stay.checkOutDate}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setSelectedStay(stay);
                    setShowPreview(false);
                    setFeedback({ type: '', text: '' });
                  }}
                >
                  Write Review
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Review Form */}
      {selectedStay && (
        <form className="rev-card rev-form-card" onSubmit={handleSubmitReview}>
          <div className="rev-form-head">
            <h3>
              Review Your Stay — {selectedStay.accommodationName} ({selectedStay.roomNumber})
            </h3>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setSelectedStay(null)}
            >
              Cancel
            </button>
          </div>

          <div className="co-info-grid">
            <div>
              <span>Accommodation</span>
              <strong>{selectedStay.accommodationName}</strong>
            </div>
            <div>
              <span>Room Number</span>
              <strong>{selectedStay.roomNumber}</strong>
            </div>
            <div>
              <span>Booking ID</span>
              <strong>{selectedStay.bookingId}</strong>
            </div>
            <div>
              <span>Stay Duration / Check-out</span>
              <strong>
                {selectedStay.totalStayDuration} ({selectedStay.checkOutDate})
              </strong>
            </div>
          </div>

          <div className="rev-stars-grid">
            <StarRatingInput
              label="Cleanliness Rating"
              value={ratings.cleanliness}
              onChange={(val) => setRatings((p) => ({ ...p, cleanliness: val }))}
            />
            <StarRatingInput
              label="Communication Rating"
              value={ratings.communication}
              onChange={(val) => setRatings((p) => ({ ...p, communication: val }))}
            />
            <StarRatingInput
              label="Responsibility Rating"
              value={ratings.responsibility}
              onChange={(val) => setRatings((p) => ({ ...p, responsibility: val }))}
            />
            <StarRatingInput
              label="Overall Experience"
              value={ratings.overall}
              onChange={(val) => setRatings((p) => ({ ...p, overall: val }))}
            />
          </div>

          <div className="form-group">
            <label htmlFor="rev-feedback-text">
              Written Feedback * ({feedbackText.length} / {MAX_FEEDBACK_CHARS})
            </label>
            <textarea
              id="rev-feedback-text"
              rows={4}
              maxLength={MAX_FEEDBACK_CHARS}
              placeholder="Share your honest experience about the room, facilities, and stay..."
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
            />
          </div>

          {showPreview && (
            <div className="rev-preview-box">
              <h4>Preview Before Submission</h4>
              <p>
                Cleanliness: {ratings.cleanliness}/5 &bull; Communication: {ratings.communication}/5
                &bull; Responsibility: {ratings.responsibility}/5 &bull; Overall:{' '}
                {ratings.overall}/5
              </p>
              <p style={{ marginTop: 6 }}>{feedbackText || '(No feedback entered)'}</p>
            </div>
          )}

          <div className="sr-btn-row">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setShowPreview((p) => !p)}
            >
              <Eye size={15} /> {showPreview ? 'Hide Preview' : 'Preview Feedback'}
            </button>
            <button type="submit" className="btn btn-primary">
              Submit Review
            </button>
          </div>
        </form>
      )}

      {/* Your Submitted Reviews & History */}
      <div className="rev-card">
        <h3>Your Submitted Reviews ({userReviews.length})</h3>
        {userReviews.length === 0 ? (
          <p className="myroom-muted-note">You have not submitted any reviews yet.</p>
        ) : (
          <div className="match-requests-list">
            {userReviews.map((rev) => (
              <div key={rev.reviewId} className="rev-item-card">
                <div className="rev-item-head">
                  <strong>
                    {rev.accommodationName} ({rev.roomNumber}) &bull; Booking{' '}
                    <code>{rev.bookingId}</code>
                  </strong>
                  <span
                    className={`status-pill ${
                      rev.status === 'Approved' ? 'verified' : 'reported'
                    }`}
                  >
                    {rev.status}
                    {rev.reported ? ' (Reported)' : ''}
                  </span>
                </div>
                <p className="rev-ratings-line">
                  Overall: <strong>{rev.ratings.overall}/5</strong> &bull; Cleanliness:{' '}
                  {rev.ratings.cleanliness}/5 &bull; Communication: {rev.ratings.communication}/5
                  &bull; Responsibility: {rev.ratings.responsibility}/5
                </p>
                <p className="rev-feedback-body">{rev.feedbackText}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Community Approved Reviews (with Report Option) */}
      {allApprovedReviews.length > 0 && (
        <div className="rev-card">
          <h3>Approved Accommodation Reviews ({allApprovedReviews.length})</h3>
          <div className="match-requests-list">
            {allApprovedReviews.map((rev) => (
              <div key={rev.reviewId} className="rev-item-card">
                <div className="rev-item-head">
                  <strong>
                    {rev.userName} &bull; {rev.roomNumber} ({rev.ratings.overall}/5)
                  </strong>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '4px 9px', fontSize: '0.78rem' }}
                    onClick={() => setReportTarget(rev)}
                  >
                    <Flag size={13} /> Report Review
                  </button>
                </div>
                <p className="rev-feedback-body">{rev.feedbackText}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Report Review Modal */}
      {reportTarget && (
        <div className="modal-backdrop" onClick={() => setReportTarget(null)}>
          <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setReportTarget(null)}>
              <X size={18} />
            </button>
            <div className="modal-body">
              <h3 style={{ marginBottom: 10 }}>Report Review ({reportTarget.reviewId})</h3>
              <form onSubmit={handleReportSubmit}>
                <div className="form-group">
                  <label>Report Reason *</label>
                  <select
                    required
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                  >
                    <option value="">Select reason</option>
                    {REPORT_REVIEW_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Additional Explanation</label>
                  <textarea
                    rows={3}
                    placeholder="Explain why this review is inappropriate or misleading..."
                    value={reportExplanation}
                    onChange={(e) => setReportExplanation(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                  Submit Report
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ReviewFeedbackUser;
