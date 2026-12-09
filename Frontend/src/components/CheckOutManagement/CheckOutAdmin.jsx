import React, { useState, useRef } from 'react';
import { CheckCircle2, AlertCircle, Camera } from 'lucide-react';
import {
  INSPECTION_AREAS,
  CONDITION_OPTIONS,
  getAllCheckOutRequestsForAdmin,
  adminUpdateCheckOut,
} from '../../services/checkoutService';
import './CheckOutManagement.css';

function CheckOutAdmin() {
  const [requests, setRequests] = useState(() => getAllCheckOutRequestsForAdmin());
  const [filter, setFilter] = useState('All');
  const [selectedId, setSelectedId] = useState(null);

  const [actualLeavingDate, setActualLeavingDate] = useState('');
  const [inspectionItems, setInspectionItems] = useState({});
  const [inspectionRemarks, setInspectionRemarks] = useState('');
  const [pendingRent, setPendingRent] = useState(0);
  const [damageCharges, setDamageCharges] = useState(0);
  const [otherCharges, setOtherCharges] = useState(0);
  const [adminPhotos, setAdminPhotos] = useState([]);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const fileInputRef = useRef(null);

  const filtered = requests.filter((r) => (filter === 'All' ? true : r.status === filter));
  const selectedReq =
    requests.find((r) => r.checkOutRequestId === selectedId) || filtered[0] || null;

  const selectRequest = (req) => {
    setSelectedId(req.checkOutRequestId);
    setActualLeavingDate(req.actualLeavingDate);
    setInspectionItems(req.inspectionItems || {});
    setInspectionRemarks(req.inspectionRemarks || '');
    setPendingRent(req.pendingRent || 0);
    setDamageCharges(req.damageCharges || 0);
    setOtherCharges(req.otherCharges || 0);
    setAdminPhotos(req.adminPhotos || []);
    setFeedback({ type: '', text: '' });
  };

  const handlePhotoPick = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) return;
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setAdminPhotos((prev) => [...prev, { name: file.name, dataUrl: reader.result }]);
        }
      };
      reader.readAsDataURL(file);
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const runAdminAction = (action) => {
    if (!selectedReq) return;
    setFeedback({ type: '', text: '' });
    try {
      const updated = adminUpdateCheckOut({
        checkOutRequestId: selectedReq.checkOutRequestId,
        action,
        actualLeavingDate: actualLeavingDate || selectedReq.actualLeavingDate,
        inspectionItems: Object.keys(inspectionItems).length
          ? inspectionItems
          : selectedReq.inspectionItems,
        inspectionRemarks,
        pendingRent,
        damageCharges,
        otherCharges,
        adminPhotos,
      });
      setRequests(updated);
      setFeedback({
        type: 'success',
        text: `Check-out ${selectedReq.checkOutRequestId} updated (${action}).`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="co-wrap">
      {feedback.text && (
        <div className={feedback.type === 'success' ? 'contact-success' : 'pref-error-banner'}>
          {feedback.type === 'success' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="match-filter-tabs">
        {['All', 'Pending', 'Approved', 'Rejected', 'Completed'].map((st) => (
          <button
            key={st}
            type="button"
            className={`match-tab-btn ${filter === st ? 'active' : ''}`}
            onClick={() => setFilter(st)}
          >
            {st} (
            {st === 'All' ? requests.length : requests.filter((r) => r.status === st).length})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p>No check-out requests found for this filter.</p>
      ) : (
        <div className="dashboard-table-wrap">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Student</th>
                <th>Room</th>
                <th>Joining</th>
                <th>Actual Leaving</th>
                <th>Duration</th>
                <th>Refundable Deposit</th>
                <th>Status</th>
                <th>Manage</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((req) => (
                <tr key={req.checkOutRequestId}>
                  <td>
                    <code>{req.checkOutRequestId}</code>
                  </td>
                  <td>{req.userName}</td>
                  <td>{req.roomNumber}</td>
                  <td>{req.joiningDate}</td>
                  <td>{req.actualLeavingDate}</td>
                  <td>{req.stayDurationLabel}</td>
                  <td>₹{Number(req.refundableDeposit).toLocaleString('en-IN')}</td>
                  <td>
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
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                      onClick={() => selectRequest(req)}
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedReq && (
        <div className="co-card">
          <h3>
            Manage Check-Out — {selectedReq.checkOutRequestId} ({selectedReq.userName})
          </h3>

          <div className="pref-form-grid">
            <div className="form-group">
              <label>Actual Leaving Date</label>
              <input
                type="date"
                value={actualLeavingDate || selectedReq.actualLeavingDate}
                onChange={(e) => setActualLeavingDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Pending Rent (₹)</label>
              <input
                type="number"
                min="0"
                value={pendingRent}
                onChange={(e) => setPendingRent(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Damage Charges (₹)</label>
              <input
                type="number"
                min="0"
                value={damageCharges}
                onChange={(e) => setDamageCharges(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Other Charges (₹)</label>
              <input
                type="number"
                min="0"
                value={otherCharges}
                onChange={(e) => setOtherCharges(Number(e.target.value))}
              />
            </div>
          </div>

          <h4 style={{ fontSize: '0.95rem', marginBottom: 10 }}>Room Condition Inspection</h4>
          <div className="co-inspection-grid">
            {INSPECTION_AREAS.map((area) => (
              <div key={area} className="form-group">
                <label>{area}</label>
                <select
                  value={inspectionItems[area] || selectedReq.inspectionItems?.[area] || 'Good'}
                  onChange={(e) =>
                    setInspectionItems((prev) => ({ ...prev, [area]: e.target.value }))
                  }
                >
                  {CONDITION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="form-group">
            <label>Inspection Remarks</label>
            <input
              type="text"
              placeholder="Admin inspection remarks..."
              value={inspectionRemarks}
              onChange={(e) => setInspectionRemarks(e.target.value)}
            />
          </div>

          <div style={{ marginBottom: 14 }}>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handlePhotoPick}
            />
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera size={15} /> Upload Admin Inspection Photos ({adminPhotos.length})
            </button>
          </div>

          <div className="sr-btn-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => runAdminAction('approve')}
            >
              Approve
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ borderColor: '#dc2626', color: '#dc2626' }}
              onClick={() => runAdminAction('reject')}
            >
              Reject
            </button>
            <button
              type="button"
              className="btn btn-navy"
              onClick={() => runAdminAction('update_date')}
            >
              Update Leaving Date
            </button>
            <button
              type="button"
              className="btn btn-navy"
              onClick={() => runAdminAction('save_inspection')}
            >
              Complete Inspection
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => runAdminAction('approve_refund')}
            >
              Approve Deposit Refund
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={selectedReq.status === 'Completed'}
              onClick={() => runAdminAction('complete')}
            >
              Complete Check-Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default CheckOutAdmin;
