import React, { useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import {
  getAllReplacementWorkflowsForAdmin,
  adminDecideReplacement,
} from '../../services/smartReplacementService';
import './SmartReplacement.css';

function SmartReplacementAdmin() {
  const [workflows, setWorkflows] = useState(() => getAllReplacementWorkflowsForAdmin());
  const [comments, setComments] = useState('');
  const [checkInDateOverride, setCheckInDateOverride] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const handleDecision = (workflowId, decision) => {
    setFeedback({ type: '', text: '' });
    try {
      const updated = adminDecideReplacement({
        workflowId,
        decision,
        comments,
        updatedCheckInDate: checkInDateOverride,
      });
      setWorkflows(updated);
      setComments('');
      setCheckInDateOverride('');
      setFeedback({
        type: 'success',
        text: `Replacement ${workflowId} updated (${decision}).`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="sr-admin-wrap">
      {feedback.text && (
        <div
          className={feedback.type === 'success' ? 'contact-success' : 'pref-error-banner'}
          style={{ marginBottom: 16 }}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {workflows.length === 0 ? (
        <p>No Smart Replacement requests submitted yet.</p>
      ) : (
        <div className="match-requests-list">
          {workflows.map((wf) => (
            <div key={wf.id} className="info-tile">
              <div className="sr-head-row">
                <strong>
                  {wf.id} &bull; Room {wf.roomNumber} &bull; Stage: {wf.stage}
                </strong>
                <span
                  className={`status-pill ${
                    wf.adminStatus === 'Approved'
                      ? 'verified'
                      : wf.adminStatus === 'Rejected'
                        ? 'reported'
                        : 'pending'
                  }`}
                >
                  Admin: {wf.adminStatus}
                </span>
              </div>

              <p style={{ fontSize: '0.85rem', marginBottom: 6 }}>
                <strong>Leaving Tenant:</strong> {wf.leavingTenantName} &bull;{' '}
                <strong>Remaining Tenant:</strong> {wf.remainingTenantName} &bull;{' '}
                <strong>New Candidate:</strong> {wf.selectedCandidate?.name || 'Selecting...'} (
                {wf.compatibilityDetails?.score ?? 0}% Match)
              </p>
              <p style={{ fontSize: '0.84rem', color: 'var(--slate-600)', marginBottom: 10 }}>
                <strong>Mutual Accept:</strong>{' '}
                {wf.existingTenantAccepted && wf.candidateAccepted ? 'Yes' : 'Pending'} &bull;{' '}
                <strong>Final Confirm:</strong>{' '}
                {wf.existingTenantFinalConfirm && wf.candidateFinalConfirm ? 'Yes' : 'Pending'}{' '}
                &bull; <strong>Proposed Check-in:</strong> {wf.proposedCheckInDate}
              </p>

              {wf.adminStatus !== 'Approved' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="pref-form-grid">
                    <input
                      type="text"
                      placeholder="Admin comments / rejection reason..."
                      value={comments}
                      onChange={(e) => setComments(e.target.value)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: '1px solid var(--slate-300)',
                      }}
                    />
                    <input
                      type="date"
                      value={checkInDateOverride}
                      onChange={(e) => setCheckInDateOverride(e.target.value)}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: '1px solid var(--slate-300)',
                      }}
                    />
                  </div>
                  <div className="sr-btn-row">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleDecision(wf.id, 'approve')}
                    >
                      Approve &amp; Create Booking/Membership
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ borderColor: '#dc2626', color: '#dc2626' }}
                      onClick={() => handleDecision(wf.id, 'reject')}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="btn btn-navy"
                      onClick={() => handleDecision(wf.id, 'more_info')}
                    >
                      Request Additional Information
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default SmartReplacementAdmin;
