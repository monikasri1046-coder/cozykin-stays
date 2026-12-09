import React, { useState, useRef } from 'react';
import {
  LogOut,
  Camera,
  X,
  CheckCircle2,
  AlertCircle,
  History,
  CreditCard,
} from 'lucide-react';
import {
  getUserCheckOutRequests,
  getUserStayHistory,
  submitCheckOutRequest,
} from '../../services/checkoutService';
import './CheckOutManagement.css';

function CheckOutUser({ user, activeCheckIn, linkedBooking, onCheckOutSubmitted }) {
  const [requests, setRequests] = useState(() => getUserCheckOutRequests(user?.id));
  const [stayHistory] = useState(() => getUserStayHistory(user?.id));

  const [expectedLeavingDate, setExpectedLeavingDate] = useState('');
  const [reason, setReason] = useState('');
  const [studentPhotos, setStudentPhotos] = useState([]);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const fileInputRef = useRef(null);

  const handlePhotoUpload = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) return;
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setStudentPhotos((prev) => [
            ...prev,
            { id: `${file.name}-${Date.now()}`, name: file.name, dataUrl: reader.result },
          ]);
        }
      };
      reader.readAsDataURL(file);
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      const updated = submitCheckOutRequest({
        userId: user?.id,
        userName: user?.name,
        booking: linkedBooking,
        activeCheckIn,
        expectedLeavingDate,
        reason,
        studentPhotos,
      });
      setRequests(updated);
      setExpectedLeavingDate('');
      setReason('');
      setStudentPhotos([]);
      setFeedback({
        type: 'success',
        text: 'Check-out request submitted! Status: Pending Admin Review.',
      });
      onCheckOutSubmitted?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="co-wrap">
      {feedback.text && (
        <div
          className={feedback.type === 'success' ? 'contact-success' : 'pref-error-banner'}
          role="status"
        >
          {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Request Check-Out Form */}
      {activeCheckIn && linkedBooking ? (
        <form className="co-card" onSubmit={handleSubmit}>
          <h3>
            <LogOut size={18} />
            <span>Request Check-out — {activeCheckIn.roomNumber}</span>
          </h3>
          <div className="co-info-grid">
            <div>
              <span>Booking ID</span>
              <strong>{linkedBooking.bookingId}</strong>
            </div>
            <div>
              <span>Room &amp; Bed</span>
              <strong>
                {activeCheckIn.roomNumber} ({activeCheckIn.allocatedBed})
              </strong>
            </div>
            <div>
              <span>Joining Date</span>
              <strong>{linkedBooking.joiningDate || activeCheckIn.checkInDate}</strong>
            </div>
            <div>
              <span>Monthly Rent / Deposit</span>
              <strong>
                ₹{Number(linkedBooking.rentDetails?.monthlyRent || 0).toLocaleString('en-IN')} / ₹
                {Number(linkedBooking.depositDetails?.advanceDeposit || 0).toLocaleString('en-IN')}
              </strong>
            </div>
          </div>

          <div className="pref-form-grid">
            <div className="form-group">
              <label htmlFor="co-expected-date">Expected Leaving Date *</label>
              <input
                id="co-expected-date"
                type="date"
                required
                value={expectedLeavingDate}
                onChange={(e) => setExpectedLeavingDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="co-reason">Reason for Leaving (Optional)</label>
              <input
                id="co-reason"
                type="text"
                placeholder="e.g. Course completed / relocating"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label>Upload Final Room Photos (Multiple images supported)</label>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handlePhotoUpload}
            />
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera size={16} />
              <span>Add Final Room Photos</span>
            </button>
            {studentPhotos.length > 0 && (
              <div className="checkin-photos-grid">
                {studentPhotos.map((ph) => (
                  <div key={ph.id} className="checkin-photo-item">
                    <img src={ph.dataUrl} alt={ph.name} />
                    <button
                      type="button"
                      className="checkin-photo-remove"
                      onClick={() =>
                        setStudentPhotos((prev) => prev.filter((p) => p.id !== ph.id))
                      }
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button type="submit" className="btn btn-primary">
            Submit Check-out Request
          </button>
        </form>
      ) : (
        <div className="info-tile">
          <p>No active checked-in room allocation available for check-out.</p>
        </div>
      )}

      {/* Check-out Requests & Financial Summary */}
      <div className="co-card">
        <h3>
          <CreditCard size={18} />
          <span>Check-out Summary &amp; Deposit Settlement ({requests.length})</span>
        </h3>
        {requests.length === 0 ? (
          <p className="myroom-muted-note">No check-out requests submitted yet.</p>
        ) : (
          <div className="match-requests-list">
            {requests.map((req) => (
              <div key={req.checkOutRequestId} className="co-summary-item">
                <div className="co-summary-head">
                  <strong>
                    {req.checkOutRequestId} &bull; {req.roomNumber} ({req.userName})
                  </strong>
                  <span
                    className={`status-pill ${
                      req.status === 'Completed' || req.status === 'Approved'
                        ? 'verified'
                        : req.status === 'Rejected'
                        ? 'reported'
                        : 'pending'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>

                <div className="co-info-grid">
                  <div>
                    <span>Joining Date</span>
                    <strong>{req.joiningDate}</strong>
                  </div>
                  <div>
                    <span>Actual Leaving Date</span>
                    <strong>{req.actualLeavingDate}</strong>
                  </div>
                  <div>
                    <span>Total Stay Duration</span>
                    <strong>{req.stayDurationLabel}</strong>
                  </div>
                  <div>
                    <span>Final Rent</span>
                    <strong>₹{Number(req.finalRent).toLocaleString('en-IN')}</strong>
                  </div>
                  <div>
                    <span>Original Deposit</span>
                    <strong>₹{Number(req.originalDeposit).toLocaleString('en-IN')}</strong>
                  </div>
                  <div>
                    <span>Deductions (Rent/Dmg/Other)</span>
                    <strong>
                      ₹
                      {(req.pendingRent + req.damageCharges + req.otherCharges).toLocaleString(
                        'en-IN'
                      )}
                    </strong>
                  </div>
                  <div>
                    <span>Refundable Deposit</span>
                    <strong>₹{Number(req.refundableDeposit).toLocaleString('en-IN')}</strong>
                  </div>
                  <div>
                    <span>Inspection / Settlement</span>
                    <strong>
                      {req.inspectionStatus} / {req.settlementStatus}
                    </strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Stay History */}
      <div className="co-card">
        <h3>
          <History size={18} />
          <span>Stay History ({stayHistory.length})</span>
        </h3>
        {stayHistory.length === 0 ? (
          <p className="myroom-muted-note">Your completed stays will appear here after check-out.</p>
        ) : (
          <div className="dashboard-table-wrap">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>Accommodation</th>
                  <th>Room</th>
                  <th>Joining Date</th>
                  <th>Check-out Date</th>
                  <th>Duration</th>
                  <th>Total Rent</th>
                  <th>Deposit Settlement</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stayHistory.map((h) => (
                  <tr key={h.historyId}>
                    <td>{h.accommodationName}</td>
                    <td>{h.roomNumber}</td>
                    <td>{h.joiningDate}</td>
                    <td>{h.checkOutDate}</td>
                    <td>{h.totalStayDuration}</td>
                    <td>₹{Number(h.totalRentPaid).toLocaleString('en-IN')}</td>
                    <td>{h.depositSettlement}</td>
                    <td>
                      <span className="status-pill verified">{h.checkoutStatus}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default CheckOutUser;
