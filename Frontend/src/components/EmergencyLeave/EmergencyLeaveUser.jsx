import React, { useState, useRef } from 'react';
import {
  AlertTriangle,
  Upload,
  FileText,
  X,
  CheckCircle2,
  AlertCircle,
  Users,
  LogOut,
  History,
} from 'lucide-react';
import { MUTUAL_MATCH_STATUS } from '../../services/matchRequestService';
import {
  EMERGENCY_REASONS,
  EMERGENCY_STATUS,
  ALLOWED_DOC_TYPES,
  MAX_DOC_BYTES,
  getUserEmergencyRequests,
  submitEmergencyLeaveRequest,
  submitAdditionalEmergencyInfo,
  submitEmergencyRoommateResponse,
  markEmergencyReplacementFound,
  markEmergencyNoReplacement,
  completeEmergencyCheckOut,
} from '../../services/emergencyLeaveService';
import './EmergencyLeave.css';

function getEmergencyBadgeClass(status) {
  if (
    status === EMERGENCY_STATUS.APPROVED ||
    status === EMERGENCY_STATUS.COMPLETED ||
    status === EMERGENCY_STATUS.MATCH_FOUND
  ) {
    return 'verified';
  }
  if (
    status === EMERGENCY_STATUS.REJECTED ||
    status === EMERGENCY_STATUS.NO_REPLACEMENT_FOUND
  ) {
    return 'reported';
  }
  if (status === EMERGENCY_STATUS.MORE_INFO || status === EMERGENCY_STATUS.AWAITING_ROOMMATE) {
    return 'manual';
  }
  return 'pending';
}

function EmergencyLeaveUser({
  user,
  activeCheckIn,
  matchRequests = [],
  onOpenFindRoommates,
  onCheckOutCompleted,
}) {
  const [requests, setRequests] = useState(() => getUserEmergencyRequests(user?.id));

  const [emergencyReason, setEmergencyReason] = useState('');
  const [expectedLeavingDate, setExpectedLeavingDate] = useState('');
  const [supportingDoc, setSupportingDoc] = useState(null);
  const [docError, setDocError] = useState('');
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // More Information clarification state
  const [clarifyText, setClarifyText] = useState('');
  const [clarifyDoc, setClarifyDoc] = useState(null);

  const docInputRef = useRef(null);

  const handleFilePick = (e, setter) => {
    const file = e.target.files?.[0];
    setDocError('');
    if (!file) return;

    const lower = file.name.toLowerCase();
    const validExt =
      lower.endsWith('.pdf') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.png');
    if (!ALLOWED_DOC_TYPES.includes(file.type) && !validExt) {
      setDocError('Only PDF, JPG, JPEG, or PNG files are allowed.');
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      setDocError('Supporting document must be 5 MB or less.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setter({
        name: file.name,
        type: file.type,
        dataUrl: typeof reader.result === 'string' ? reader.result : '',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      const updated = await submitEmergencyLeaveRequest({
        userId: user?.id,
        userName: user?.name,
        bookingId: activeCheckIn?.bookingId,
        roomId: activeCheckIn?.roomId,
        roomNumber: activeCheckIn?.roomNumber,
        allocatedBed: activeCheckIn?.allocatedBed,
        emergencyReason,
        expectedLeavingDate,
        supportingDoc,
        additionalDetails,
      });
      setRequests(updated);
      setEmergencyReason('');
      setExpectedLeavingDate('');
      setSupportingDoc(null);
      setAdditionalDetails('');
      if (docInputRef.current) docInputRef.current.value = '';
      setFeedback({
        type: 'success',
        text: 'Emergency Leave Request submitted! Status: Pending Emergency Admin Review.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Unable to submit emergency request.' });
    }
  };

  const confirmedMutualMatches = matchRequests.filter(
    (m) => m.mutualMatchStatus === MUTUAL_MATCH_STATUS.CONFIRMED
  );

  return (
    <div className="emg-wrap">
      {feedback.text && (
        <div
          className={feedback.type === 'success' ? 'contact-success' : 'pref-error-banner'}
          role="status"
        >
          {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {!activeCheckIn ? (
        <div className="info-tile">
          <p>
            Only users with an active, completed check-in (Module 15) can submit an Emergency Leave
            Request.
          </p>
        </div>
      ) : (
        <form className="emg-form-card" onSubmit={handleSubmit}>
          <div className="emg-form-head">
            <AlertTriangle size={20} color="#dc2626" />
            <div>
              <h3>Submit Emergency Leave Request</h3>
              <p>
                Separate urgent departure workflow (no normal 30-day notice period enforced).
              </p>
            </div>
          </div>

          {/* Auto-retrieved Allocation Details */}
          <div className="emg-auto-grid">
            <div>
              <span>User ID</span>
              <strong>{user?.id || activeCheckIn.userId}</strong>
            </div>
            <div>
              <span>Booking ID</span>
              <strong>{activeCheckIn.bookingId}</strong>
            </div>
            <div>
              <span>Room ID / Number</span>
              <strong>
                {activeCheckIn.roomId} ({activeCheckIn.roomNumber})
              </strong>
            </div>
            <div>
              <span>Bed Allocation</span>
              <strong>{activeCheckIn.allocatedBed}</strong>
            </div>
            <div>
              <span>Current Room Status</span>
              <strong>{activeCheckIn.checkInStatus}</strong>
            </div>
          </div>

          <div className="pref-form-grid">
            <div className="form-group">
              <label htmlFor="emg-reason">Emergency Reason *</label>
              <select
                id="emg-reason"
                required
                value={emergencyReason}
                onChange={(e) => setEmergencyReason(e.target.value)}
              >
                <option value="">Select emergency reason</option>
                {EMERGENCY_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="emg-leaving-date">Expected Leaving Date *</label>
              <input
                id="emg-leaving-date"
                type="date"
                required
                value={expectedLeavingDate}
                onChange={(e) => setExpectedLeavingDate(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label>Supporting Document (Optional — PDF, JPG, JPEG, PNG • Max 5 MB)</label>
            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              style={{ display: 'none' }}
              onChange={(e) => handleFilePick(e, setSupportingDoc)}
            />
            {supportingDoc ? (
              <div className="emg-doc-chip">
                <FileText size={16} />
                <span>{supportingDoc.name}</span>
                <button type="button" onClick={() => setSupportingDoc(null)}>
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => docInputRef.current?.click()}
              >
                <Upload size={16} />
                <span>Upload Supporting Document (Optional)</span>
              </button>
            )}
            {docError && <p className="pref-field-error">{docError}</p>}
          </div>

          <div className="form-group">
            <label htmlFor="emg-details">Additional Details (Optional)</label>
            <textarea
              id="emg-details"
              rows={3}
              placeholder="Explain the emergency situation..."
              value={additionalDetails}
              onChange={(e) => setAdditionalDetails(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary">
            Submit Emergency Request
          </button>
        </form>
      )}

      {/* User Emergency Requests & Status History */}
      <div className="emg-list-section">
        <h3>Your Emergency Leave Requests ({requests.length})</h3>
        {requests.length === 0 ? (
          <p className="myroom-muted-note">No emergency leave requests submitted yet.</p>
        ) : (
          <div className="match-requests-list">
            {requests.map((req) => (
              <div key={req.emergencyRequestId} className="info-tile emg-req-card">
                <div className="emg-req-head">
                  <div>
                    <strong>
                      {req.emergencyRequestId} &bull; {req.emergencyReason}
                    </strong>
                    <p className="emg-req-sub">
                      Room {req.roomNumber} ({req.allocatedBed}) &bull; Booking{' '}
                      <code>{req.bookingId}</code> &bull; Leaving: {req.expectedLeavingDate}
                    </p>
                  </div>
                  <span className={`status-pill ${getEmergencyBadgeClass(req.status)}`}>
                    {req.status}
                  </span>
                </div>

                {req.adminComments && (
                  <p className="emg-admin-note">
                    <strong>Admin Note ({req.adminDecision}):</strong> {req.adminComments}
                  </p>
                )}

                {/* More Information Requested -> User Clarification */}
                {req.status === EMERGENCY_STATUS.MORE_INFO && (
                  <div className="emg-action-box">
                    <h4>Admin Requested Additional Information</h4>
                    <textarea
                      rows={2}
                      placeholder="Enter requested clarification..."
                      value={clarifyText}
                      onChange={(e) => setClarifyText(e.target.value)}
                    />
                    <div className="emg-clarify-actions">
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => handleFilePick(e, setClarifyDoc)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={async () => {
                          try {
                            const updated = await submitAdditionalEmergencyInfo({
                              emergencyRequestId: req.emergencyRequestId,
                              userId: user?.id,
                              userName: user?.name,
                              additionalText: clarifyText,
                              supportingDoc: clarifyDoc,
                            });
                            setRequests(updated);
                            setClarifyText('');
                            setClarifyDoc(null);
                            setFeedback({
                              type: 'success',
                              text: 'Additional information submitted. Status returned to Pending Emergency Admin Review.',
                            });
                          } catch (err) {
                            setFeedback({ type: 'error', text: err.message });
                          }
                        }}
                      >
                        Submit Requested Information
                      </button>
                    </div>
                  </div>
                )}

                {/* Remaining Roommate Response */}
                {req.status === EMERGENCY_STATUS.AWAITING_ROOMMATE && (
                  <div className="emg-action-box">
                    <h4>
                      <Users size={15} /> Remaining Roommate Notification
                    </h4>
                    <p>
                      An emergency vacancy may occur on {req.expectedLeavingDate}. Do remaining
                      roommates require an urgent replacement?
                    </p>
                    <div className="emg-btn-row">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={async () => {
                          await submitEmergencyRoommateResponse({
                            emergencyRequestId: req.emergencyRequestId,
                            roommateId: user?.id,
                            roommateName: user?.name,
                            choice: 'YES',
                          });
                          setRequests(getUserEmergencyRequests(user?.id));
                        }}
                      >
                        YES – Urgent Replacement Required
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={async () => {
                          await submitEmergencyRoommateResponse({
                            emergencyRequestId: req.emergencyRequestId,
                            roommateId: user?.id,
                            roommateName: user?.name,
                            choice: 'NO',
                          });
                          setRequests(getUserEmergencyRequests(user?.id));
                        }}
                      >
                        NO – Replacement Not Required
                      </button>
                    </div>
                  </div>
                )}

                {/* Urgent Replacement Search */}
                {req.status === EMERGENCY_STATUS.URGENT_SEARCHING && (
                  <div className="emg-action-box">
                    <h4>Urgent Replacement Search Active</h4>
                    <div className="emg-btn-row">
                      {onOpenFindRoommates && (
                        <button
                          type="button"
                          className="btn btn-navy"
                          onClick={onOpenFindRoommates}
                        >
                          Open Find Roommates &amp; Module 10
                        </button>
                      )}
                      {confirmedMutualMatches.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => {
                            const m = confirmedMutualMatches[0];
                            const candId = m.direction === 'Sent' ? m.receiverId : m.senderId;
                            const candName =
                              m.direction === 'Sent' ? m.receiverName : m.senderName;
                            markEmergencyReplacementFound(
                              req.emergencyRequestId,
                              candId,
                              candName
                            );
                            setRequests(getUserEmergencyRequests(user?.id));
                          }}
                        >
                          Link Confirmed Mutual Match
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => {
                          markEmergencyNoReplacement(req.emergencyRequestId);
                          setRequests(getUserEmergencyRequests(user?.id));
                        }}
                      >
                        Mark No Replacement Found
                      </button>
                    </div>
                  </div>
                )}

                {/* Authorized Check-out after Admin Approval */}
                {req.adminDecision === 'Approved' &&
                  !req.checkOutDate &&
                  req.status !== EMERGENCY_STATUS.AWAITING_ROOMMATE && (
                    <div style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          completeEmergencyCheckOut(req.emergencyRequestId);
                          setRequests(getUserEmergencyRequests(user?.id));
                          onCheckOutCompleted?.();
                          setFeedback({
                            type: 'success',
                            text: 'Emergency check-out completed and bed released.',
                          });
                        }}
                      >
                        <LogOut size={15} />
                        <span>Complete Emergency Check-Out</span>
                      </button>
                    </div>
                  )}

                {/* History */}
                {req.history?.length > 0 && (
                  <details className="emg-history-details">
                    <summary>
                      <History size={14} /> View Request History ({req.history.length})
                    </summary>
                    <ul>
                      {req.history.map((h, i) => (
                        <li key={i}>
                          <strong>{h.action}</strong> ({h.status}) — {h.notes} [
                          {new Date(h.date).toLocaleString()}]
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default EmergencyLeaveUser;
