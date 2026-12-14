import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, FileText } from 'lucide-react';
import {
  EMERGENCY_STATUS,
  getAllEmergencyRequestsForAdmin,
  adminEmergencyDecision,
} from '../../services/emergencyLeaveService';
import './EmergencyLeave.css';

function EmergencyLeaveAdmin({ adminUser }) {
  const [requests, setRequests] = useState(() => getAllEmergencyRequestsForAdmin());
  const [filter, setFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'rejected' | 'more_info'
  const [selectedId, setSelectedId] = useState(null);
  const [comments, setComments] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const filteredRequests = requests.filter((r) => {
    if (filter === 'pending') return r.status === EMERGENCY_STATUS.PENDING_REVIEW;
    if (filter === 'approved') return r.adminDecision === 'Approved';
    if (filter === 'rejected') return r.status === EMERGENCY_STATUS.REJECTED;
    if (filter === 'more_info') return r.status === EMERGENCY_STATUS.MORE_INFO;
    return true;
  });

  const selectedReq =
    requests.find((r) => r.emergencyRequestId === selectedId) || filteredRequests[0] || null;

  const handleAction = async (decision) => {
    if (!selectedReq) return;
    setFeedback({ type: '', text: '' });
    try {
      const updated = await adminEmergencyDecision({
        emergencyRequestId: selectedReq.emergencyRequestId,
        adminId: adminUser?.id,
        adminName: adminUser?.name,
        decision,
        comments,
      });
      setRequests(updated);
      setComments('');
      setFeedback({
        type: 'success',
        text: `Emergency request ${selectedReq.emergencyRequestId} updated (${decision}).`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Unable to process request.' });
    }
  };

  return (
    <div className="emg-admin-wrap">
      {feedback.text && (
        <div
          className={feedback.type === 'success' ? 'contact-success' : 'pref-error-banner'}
          style={{ marginBottom: 16 }}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="match-filter-tabs">
        {[
          { id: 'all', label: `All Emergency Requests (${requests.length})` },
          {
            id: 'pending',
            label: `Pending Review (${
              requests.filter((r) => r.status === EMERGENCY_STATUS.PENDING_REVIEW).length
            })`,
          },
          {
            id: 'approved',
            label: `Approved (${requests.filter((r) => r.adminDecision === 'Approved').length})`,
          },
          {
            id: 'rejected',
            label: `Rejected (${
              requests.filter((r) => r.status === EMERGENCY_STATUS.REJECTED).length
            })`,
          },
          {
            id: 'more_info',
            label: `More Information Requested (${
              requests.filter((r) => r.status === EMERGENCY_STATUS.MORE_INFO).length
            })`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`match-tab-btn ${filter === tab.id ? 'active' : ''}`}
            onClick={() => setFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filteredRequests.length === 0 ? (
        <p>No emergency leave requests match this filter.</p>
      ) : (
        <div className="dashboard-table-wrap" style={{ marginBottom: 20 }}>
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>User</th>
                <th>Room / Booking</th>
                <th>Emergency Reason</th>
                <th>Expected Leaving</th>
                <th>Request Date</th>
                <th>Status</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.map((req) => (
                <tr key={req.emergencyRequestId}>
                  <td>
                    <code>{req.emergencyRequestId}</code>
                  </td>
                  <td>
                    {req.userName} ({req.userId})
                  </td>
                  <td>
                    {req.roomNumber} &bull; <code>{req.bookingId}</code>
                  </td>
                  <td>{req.emergencyReason}</td>
                  <td>{req.expectedLeavingDate}</td>
                  <td>{new Date(req.requestDate).toLocaleDateString()}</td>
                  <td>
                    <span
                      className={`status-pill ${
                        req.adminDecision === 'Approved'
                          ? 'verified'
                          : req.status === EMERGENCY_STATUS.REJECTED
                            ? 'reported'
                            : 'pending'
                      }`}
                    >
                      {req.status}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                      onClick={() => setSelectedId(req.emergencyRequestId)}
                    >
                      Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedReq && (
        <div className="info-tile emg-admin-detail">
          <h3>
            Review Emergency Request — {selectedReq.emergencyRequestId} ({selectedReq.userName})
          </h3>
          <p>
            <strong>Room:</strong> {selectedReq.roomNumber} ({selectedReq.allocatedBed}) &bull;{' '}
            <strong>Booking:</strong> {selectedReq.bookingId} &bull; <strong>Reason:</strong>{' '}
            {selectedReq.emergencyReason} &bull; <strong>Leaving:</strong>{' '}
            {selectedReq.expectedLeavingDate}
          </p>
          {selectedReq.additionalDetails && (
            <p style={{ marginTop: 6 }}>
              <strong>Details:</strong> {selectedReq.additionalDetails}
            </p>
          )}
          {selectedReq.supportingDoc && (
            <p style={{ marginTop: 6 }}>
              <FileText size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              <strong>Supporting Document:</strong>{' '}
              <a
                href={selectedReq.supportingDoc.dataUrl}
                download={selectedReq.supportingDoc.name}
                style={{ color: 'var(--teal-600)', textDecoration: 'underline' }}
              >
                {selectedReq.supportingDoc.name}
              </a>
            </p>
          )}

          <div style={{ marginTop: 12 }}>
            <input
              type="text"
              placeholder="Admin comments / rejection reason / clarification request..."
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: 8,
                border: '1px solid var(--slate-300)',
                marginBottom: 10,
              }}
            />
            <div className="emg-btn-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleAction('approve')}
              >
                Approve
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ borderColor: '#dc2626', color: '#dc2626' }}
                onClick={() => handleAction('reject')}
              >
                Reject
              </button>
              <button
                type="button"
                className="btn btn-navy"
                onClick={() => handleAction('more_info')}
              >
                Request More Information
              </button>
            </div>
          </div>

          {selectedReq.history?.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <h4 style={{ fontSize: '0.88rem', marginBottom: 4 }}>Request History</h4>
              <ul style={{ paddingLeft: 18, fontSize: '0.82rem', color: 'var(--slate-600)' }}>
                {selectedReq.history.map((h, i) => (
                  <li key={i}>
                    <strong>{h.action}</strong> ({h.status}) — {h.notes} [
                    {new Date(h.date).toLocaleString()}]
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default EmergencyLeaveAdmin;
