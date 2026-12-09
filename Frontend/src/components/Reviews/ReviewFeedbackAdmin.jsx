import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  getAllReviews,
  getAllReviewReports,
  adminModerateReview,
} from '../../services/reviewService';
import './Reviews.css';

function ReviewFeedbackAdmin() {
  const [reviews, setReviews] = useState(() => getAllReviews());
  const [reports] = useState(() => getAllReviewReports());
  const [roomFilter, setRoomFilter] = useState('All');
  const [reportedOnly, setReportedOnly] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const roomOptions = ['All', ...new Set(reviews.map((r) => r.roomNumber))];
  const filtered = reviews.filter((r) => {
    if (roomFilter !== 'All' && r.roomNumber !== roomFilter) return false;
    if (reportedOnly && !r.reported) return false;
    return true;
  });

  const approvedList = reviews.filter((r) => r.status === 'Approved');
  const avgOverall = approvedList.length
    ? (
        approvedList.reduce((sum, r) => sum + Number(r.ratings?.overall || 0), 0) /
        approvedList.length
      ).toFixed(1)
    : '0.0';

  const handleModerate = (reviewId, decision) => {
    const updated = adminModerateReview(reviewId, decision);
    setReviews(updated);
    setFeedbackMsg(`Review ${reviewId} marked as ${decision}.`);
  };

  return (
    <div className="rev-wrap">
      {feedbackMsg && (
        <div className="contact-success" role="status">
          <CheckCircle2 size={17} />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Review Statistics */}
      <div className="co-info-grid">
        <div>
          <span>Total Reviews</span>
          <strong>{reviews.length}</strong>
        </div>
        <div>
          <span>Approved Public Reviews</span>
          <strong>{approvedList.length}</strong>
        </div>
        <div>
          <span>Reported Reviews</span>
          <strong>{reviews.filter((r) => r.reported).length}</strong>
        </div>
        <div>
          <span>Avg Overall Rating</span>
          <strong>{avgOverall} / 5</strong>
        </div>
      </div>

      {/* Filters */}
      <div className="sr-btn-row" style={{ alignItems: 'center' }}>
        <select
          value={roomFilter}
          onChange={(e) => setRoomFilter(e.target.value)}
          style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid var(--slate-300)' }}
        >
          {roomOptions.map((rm) => (
            <option key={rm} value={rm}>
              Room: {rm}
            </option>
          ))}
        </select>

        <label className="pref-check-label">
          <input
            type="checkbox"
            checked={reportedOnly}
            onChange={(e) => setReportedOnly(e.target.checked)}
          />
          <span>Reported Reviews Only</span>
        </label>
      </div>

      {filtered.length === 0 ? (
        <p>No reviews match the current filter.</p>
      ) : (
        <div className="match-requests-list">
          {filtered.map((rev) => {
            const revReports = reports.filter((rp) => rp.reviewId === rev.reviewId);
            return (
              <div key={rev.reviewId} className="rev-item-card">
                <div className="rev-item-head">
                  <strong>
                    {rev.reviewId} &bull; {rev.userName} &bull; {rev.accommodationName} (
                    {rev.roomNumber})
                  </strong>
                  <span
                    className={`status-pill ${
                      rev.status === 'Approved' ? 'verified' : 'reported'
                    }`}
                  >
                    {rev.status}
                    {rev.reported ? ' • Reported' : ''}
                  </span>
                </div>
                <p className="rev-ratings-line">
                  Overall: <strong>{rev.ratings.overall}/5</strong> &bull; Cleanliness:{' '}
                  {rev.ratings.cleanliness}/5 &bull; Communication: {rev.ratings.communication}/5
                  &bull; Responsibility: {rev.ratings.responsibility}/5
                </p>
                <p className="rev-feedback-body">{rev.feedbackText}</p>

                {revReports.length > 0 && (
                  <div className="rev-report-reasons">
                    <strong>Report Reasons:</strong>
                    <ul>
                      {revReports.map((rp) => (
                        <li key={rp.reportId}>
                          {rp.reason} {rp.explanation ? `— ${rp.explanation}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="sr-btn-row" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                    onClick={() => handleModerate(rev.reviewId, 'Approved')}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                    onClick={() => handleModerate(rev.reviewId, 'Rejected')}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{
                      padding: '5px 10px',
                      fontSize: '0.78rem',
                      color: '#dc2626',
                      borderColor: '#dc2626',
                    }}
                    onClick={() => handleModerate(rev.reviewId, 'Removed')}
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ReviewFeedbackAdmin;
