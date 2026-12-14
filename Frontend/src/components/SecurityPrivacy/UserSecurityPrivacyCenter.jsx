import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Monitor,
  Lock,
  FileText,
  Trash2,
  AlertTriangle,
  LogOut,
  Download,
} from 'lucide-react';
import {
  getUserDeviceSessions,
  revokeDeviceSession,
  revokeOtherDeviceSessions,
  getUserConsentRecords,
  saveUserConsent,
  getDataRequests,
  submitDataRequest,
  getAppeals,
  submitAccountAppeal,
  checkUserAccountAccessStatus,
} from '../../services/securityPrivacyService';
import './SecurityPrivacy.css';

export default function UserSecurityPrivacyCenter({ user }) {
  const userId = user?.id || 'USR-DEMO';
  const [subTab, setSubTab] = useState('sessions');
  const [sessions, setSessions] = useState([]);
  const [consents, setConsents] = useState([]);
  const [dataRequests, setDataRequests] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [feedback, setFeedback] = useState('');

  // Data request form
  const [reqType, setReqType] = useState('Data Access');
  const [reqDetails, setReqDetails] = useState('');

  // Appeal form
  const [appealReason, setAppealReason] = useState('Incorrect Suspension / False Positive');
  const [appealDetails, setAppealDetails] = useState('');

  const refreshData = () => {
    setSessions(getUserDeviceSessions(userId));
    setConsents(getUserConsentRecords(userId));
    setDataRequests(getDataRequests(userId));
    setAppeals(getAppeals(userId));
  };

  useEffect(() => {
    refreshData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const accessStatus = checkUserAccountAccessStatus(user);

  const handleRevokeSession = (sessionId) => {
    revokeDeviceSession(sessionId);
    refreshData();
    setFeedback('Selected device session has been logged out.');
  };

  const handleRevokeOthers = () => {
    revokeOtherDeviceSessions(userId);
    refreshData();
    setFeedback('All other device sessions have been logged out.');
  };

  const handleToggleConsent = (purposeId, nextGranted) => {
    saveUserConsent({ userId, purposeId, granted: nextGranted });
    refreshData();
    setFeedback('Privacy consent preference updated and recorded.');
  };

  const handleSubmitDataRequest = (e) => {
    e.preventDefault();
    submitDataRequest({
      userId,
      userName: user?.name || 'Registered User',
      type: reqType,
      details: reqDetails.trim() || `${reqType} submitted via Privacy Center.`,
    });
    setReqDetails('');
    refreshData();
    setFeedback(`Your ${reqType} request has been submitted under DPDP compliance rules.`);
  };

  const handleDownloadDataSummary = () => {
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      account: { id: user?.id, name: user?.name, email: user?.email, role: user?.role },
      consents,
      activeSessionsCount: sessions.filter((s) => s.status === 'Active').length,
      note: 'Sensitive credentials and raw biometric/Aadhaar numbers are never stored or exported.',
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cozykin-privacy-export-${userId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitAppeal = (e) => {
    e.preventDefault();
    if (!appealDetails.trim()) return;
    submitAccountAppeal({
      userId,
      userName: user?.name || 'Registered User',
      email: user?.email || '',
      reason: appealReason,
      details: appealDetails.trim(),
    });
    setAppealDetails('');
    refreshData();
    setFeedback('Your appeal has been submitted for Admin security review.');
  };

  return (
    <div className="sp-container">
      <div className="sp-subtabs">
        <button
          type="button"
          className={`sp-subtab-btn ${subTab === 'sessions' ? 'active' : ''}`}
          onClick={() => {
            setSubTab('sessions');
            setFeedback('');
          }}
        >
          <Monitor size={16} /> Device &amp; Session Management
        </button>
        <button
          type="button"
          className={`sp-subtab-btn ${subTab === 'privacy' ? 'active' : ''}`}
          onClick={() => {
            setSubTab('privacy');
            setFeedback('');
          }}
        >
          <ShieldCheck size={16} /> Privacy &amp; Consent Center (DPDP)
        </button>
        <button
          type="button"
          className={`sp-subtab-btn ${subTab === 'deletion' ? 'active' : ''}`}
          onClick={() => {
            setSubTab('deletion');
            setFeedback('');
          }}
        >
          <Trash2 size={16} /> Data Access &amp; Deletion
        </button>
        <button
          type="button"
          className={`sp-subtab-btn ${subTab === 'appeals' ? 'active' : ''}`}
          onClick={() => {
            setSubTab('appeals');
            setFeedback('');
          }}
        >
          <AlertTriangle size={16} /> Account Status &amp; Appeals
        </button>
      </div>

      {feedback && <div className="sp-alert sp-alert-success">{feedback}</div>}

      {subTab === 'sessions' && (
        <div className="sp-card">
          <div className="sp-card-header">
            <div>
              <h3>
                <Monitor size={18} /> Device &amp; Session Management
              </h3>
              <p className="sp-card-subtitle">
                Monitor active logins, spot unfamiliar devices, and revoke remote sessions anytime.
              </p>
            </div>
            <button type="button" className="sp-btn sp-btn-outline" onClick={handleRevokeOthers}>
              <LogOut size={15} /> Log Out All Other Devices
            </button>
          </div>

          {sessions.length === 0 ? (
            <p className="sp-card-subtitle">No recorded device sessions yet for this account.</p>
          ) : (
            <div className="sp-table-wrap">
              <table className="sp-table">
                <thead>
                  <tr>
                    <th>Device Name</th>
                    <th>Browser</th>
                    <th>Login Date</th>
                    <th>Last Active</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.sessionId}>
                      <td>
                        <strong>{s.deviceName}</strong>{' '}
                        {s.isCurrentDevice && (
                          <span className="sp-badge sp-badge-blue">Current Device</span>
                        )}
                      </td>
                      <td>{s.browser}</td>
                      <td>{new Date(s.loginDate).toLocaleString()}</td>
                      <td>{new Date(s.lastActiveDate).toLocaleString()}</td>
                      <td>
                        <span
                          className={`sp-badge ${s.status === 'Active' ? 'sp-badge-green' : 'sp-badge-slate'}`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td>
                        {s.status === 'Active' && !s.isCurrentDevice ? (
                          <button
                            type="button"
                            className="sp-btn sp-btn-danger"
                            onClick={() => handleRevokeSession(s.sessionId)}
                          >
                            Log Out Device
                          </button>
                        ) : (
                          <span className="sp-card-subtitle">
                            {s.isCurrentDevice ? 'Active Here' : 'Ended'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'privacy' && (
        <div className="sp-card">
          <div className="sp-card-header">
            <div>
              <h3>
                <Lock size={18} /> Privacy Notice &amp; Consent Management (DPDP Act, 2023)
              </h3>
              <p className="sp-card-subtitle">
                Cozykin Stays collects only necessary data for accommodation search, roommate
                matching, and safety verification.
              </p>
            </div>
            <span className="sp-badge sp-badge-blue">Policy DPDP-v2025.1</span>
          </div>

          <div className="sp-alert sp-alert-info">
            <strong>Aadhaar &amp; Document Privacy Protection:</strong> We do not store full Aadhaar
            numbers or raw biometric templates. Verification documents and condition photos use
            private, access-controlled storage with no public URLs.
          </div>

          <div className="sp-consent-list">
            {consents.map((c) => (
              <div key={c.purposeId} className="sp-consent-item">
                <div>
                  <strong>{c.title}</strong>{' '}
                  <span className={`sp-badge ${c.required ? 'sp-badge-slate' : 'sp-badge-amber'}`}>
                    {c.required ? 'Required for Service' : 'Optional Consent'}
                  </span>
                  <p className="sp-card-subtitle">{c.purpose}</p>
                  <p className="sp-card-subtitle">
                    Version: {c.version} ·{' '}
                    {c.granted
                      ? `Granted ${new Date(c.timestamp).toLocaleDateString()}`
                      : `Withdrawn ${c.withdrawnAt ? new Date(c.withdrawnAt).toLocaleDateString() : ''}`}
                  </p>
                </div>
                <div>
                  {c.required ? (
                    <span className="sp-badge sp-badge-green">Active</span>
                  ) : (
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: '0.85rem',
                        fontWeight: 600,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(c.granted)}
                        onChange={(e) => handleToggleConsent(c.purposeId, e.target.checked)}
                      />
                      {c.granted ? 'Granted (Uncheck to Withdraw)' : 'Not Granted'}
                    </label>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'deletion' && (
        <div className="sp-card">
          <div className="sp-card-header">
            <div>
              <h3>
                <FileText size={18} /> Data Access, Correction &amp; Account Deletion
              </h3>
              <p className="sp-card-subtitle">
                Exercise your rights under the DPDP Act, 2023. Statutory booking, payment, and audit
                records are retained only as required by law.
              </p>
            </div>
            <button
              type="button"
              className="sp-btn sp-btn-outline"
              onClick={handleDownloadDataSummary}
            >
              <Download size={15} /> Export My Data Summary
            </button>
          </div>

          <form
            onSubmit={handleSubmitDataRequest}
            className="sp-form-grid"
            style={{ marginBottom: 18 }}
          >
            <div className="sp-field">
              <label>Request Type</label>
              <select value={reqType} onChange={(e) => setReqType(e.target.value)}>
                <option value="Data Access">Data Access Request</option>
                <option value="Data Correction">Data Correction Request</option>
                <option value="Account & Data Deletion">Account &amp; Data Deletion Request</option>
              </select>
            </div>
            <div className="sp-field">
              <label>Details / Reason</label>
              <input
                type="text"
                value={reqDetails}
                onChange={(e) => setReqDetails(e.target.value)}
                placeholder="Specify correction fields or deletion confirmation..."
              />
            </div>
            <div className="sp-field" style={{ justifyContent: 'flex-end' }}>
              <button
                type="submit"
                className={`sp-btn ${reqType === 'Account & Data Deletion' ? 'sp-btn-danger' : 'sp-btn-primary'}`}
              >
                Submit {reqType}
              </button>
            </div>
          </form>

          {dataRequests.length > 0 && (
            <div className="sp-table-wrap">
              <table className="sp-table">
                <thead>
                  <tr>
                    <th>Request ID</th>
                    <th>Type</th>
                    <th>Details</th>
                    <th>Status</th>
                    <th>Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {dataRequests.map((r) => (
                    <tr key={r.id}>
                      <td>{r.id}</td>
                      <td>{r.type}</td>
                      <td>
                        {r.details}
                        {r.retentionNote && (
                          <div className="sp-card-subtitle">{r.retentionNote}</div>
                        )}
                      </td>
                      <td>
                        <span className="sp-badge sp-badge-amber">{r.status}</span>
                      </td>
                      <td>{new Date(r.submittedAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'appeals' && (
        <div className="sp-card">
          <div className="sp-card-header">
            <div>
              <h3>
                <AlertTriangle size={18} /> Account Standing &amp; Appeals
              </h3>
              <p className="sp-card-subtitle">
                Current Standing:{' '}
                <span
                  className={`sp-badge ${accessStatus.allowed ? 'sp-badge-green' : 'sp-badge-red'}`}
                >
                  {accessStatus.status}
                </span>
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitAppeal} className="sp-form-grid" style={{ marginBottom: 16 }}>
            <div className="sp-field">
              <label>Appeal Category</label>
              <select value={appealReason} onChange={(e) => setAppealReason(e.target.value)}>
                <option value="Incorrect Suspension / False Positive">
                  Incorrect Suspension / False Positive
                </option>
                <option value="Duplicate Identity Clarification">
                  Duplicate Identity Clarification
                </option>
                <option value="Suspicious Login Verification">Suspicious Login Verification</option>
              </select>
            </div>
            <div className="sp-field">
              <label>Explanation</label>
              <input
                type="text"
                value={appealDetails}
                onChange={(e) => setAppealDetails(e.target.value)}
                placeholder="Provide context for Admin security review..."
                required
              />
            </div>
            <div className="sp-field" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="sp-btn sp-btn-primary">
                Submit Appeal
              </button>
            </div>
          </form>

          {appeals.length > 0 && (
            <div className="sp-table-wrap">
              <table className="sp-table">
                <thead>
                  <tr>
                    <th>Appeal ID</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th>Admin Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {appeals.map((a) => (
                    <tr key={a.id}>
                      <td>{a.id}</td>
                      <td>
                        {a.reason} — {a.details}
                      </td>
                      <td>
                        <span
                          className={`sp-badge ${a.status === 'Approved' ? 'sp-badge-green' : a.status === 'Rejected' ? 'sp-badge-red' : 'sp-badge-amber'}`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td>{a.adminNotes || 'Awaiting review'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
