import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Lock,
  Users,
  Monitor,
  FileWarning,
  CheckCircle2,
  Ban,
  Settings,
} from 'lucide-react';
import {
  getSecurityIncidents,
  resolveSecurityIncident,
  getAllLoginAttemptReports,
  getOtpFailureReports,
  getAllDeviceSessions,
  revokeDeviceSession,
  getAppeals,
  reviewAccountAppeal,
  setAccountSecurityStatus,
  getDataRequests,
  getDpdpComplianceConfig,
  updateDpdpComplianceConfig,
} from '../../services/securityPrivacyService';
import { getManagedUsers } from '../../services/adminControlService';
import './SecurityPrivacy.css';

export default function AdminSecurityManagement({ currentUser }) {
  const isSuperAdmin = currentUser?.role === 'superadmin';
  const adminName = currentUser?.name || 'Admin';

  const [subTab, setSubTab] = useState('overview');
  const [incidents, setIncidents] = useState([]);
  const [loginReports, setLoginReports] = useState([]);
  const [otpFailures, setOtpFailures] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [dataRequests, setDataRequests] = useState([]);
  const [users, setUsers] = useState([]);
  const [dpdpConfig, setDpdpConfig] = useState(getDpdpComplianceConfig());
  const [duplicateAlerts, setDuplicateAlerts] = useState([]);
  const [feedback, setFeedback] = useState('');

  // Quick block/suspend state
  const [targetUserId, setTargetUserId] = useState('');
  const [targetStatus, setTargetStatus] = useState('Suspended');
  const [blockReason, setBlockReason] = useState('');

  const refresh = () => {
    setIncidents(getSecurityIncidents());
    setLoginReports(getAllLoginAttemptReports());
    setOtpFailures(getOtpFailureReports());
    setSessions(getAllDeviceSessions());
    setAppeals(getAppeals());
    setDataRequests(getDataRequests());
    setUsers(getManagedUsers());
    setDpdpConfig(getDpdpComplianceConfig());
    try {
      const raw = localStorage.getItem('cozykin_sec_duplicate_alerts');
      setDuplicateAlerts(raw ? JSON.parse(raw) : []);
    } catch {
      setDuplicateAlerts([]);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleResolveIncident = (id) => {
    resolveSecurityIncident(id, adminName);
    refresh();
    setFeedback(`Incident ${id} marked as Resolved.`);
  };

  const handleAccountAction = (e) => {
    e.preventDefault();
    if (!targetUserId) return;
    setAccountSecurityStatus({
      userId: targetUserId,
      status: targetStatus,
      reason: blockReason.trim() || `Updated by ${adminName}`,
      adminName,
    });
    setBlockReason('');
    refresh();
    setFeedback(`User ${targetUserId} status updated to ${targetStatus}.`);
  };

  const handleAppealDecision = (appealId, decision) => {
    reviewAccountAppeal({
      appealId,
      decision,
      adminNotes:
        decision === 'Approved'
          ? 'Verified and reactivated by Admin.'
          : 'Security violation upheld.',
      adminName,
    });
    refresh();
    setFeedback(`Appeal ${appealId} ${decision}.`);
  };

  const handleSaveDpdpConfig = (e) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    updateDpdpComplianceConfig(dpdpConfig, adminName);
    refresh();
    setFeedback('DPDP & Security Policy settings updated.');
  };

  const highRiskCount = incidents.filter(
    (i) => i.riskLevel === 'High Risk' && i.status === 'Open'
  ).length;
  const lockedCount = loginReports.filter((r) => r.locked).length;
  const activeSessionCount = sessions.filter((s) => s.status === 'Active').length;
  const pendingAppealsCount = appeals.filter((a) => a.status === 'Pending Review').length;

  return (
    <div className="sp-container">
      <div className="sp-subtabs">
        <button
          type="button"
          className={`sp-subtab-btn ${subTab === 'overview' ? 'active' : ''}`}
          onClick={() => setSubTab('overview')}
        >
          <ShieldAlert size={15} /> Security Overview &amp; Incidents
        </button>
        <button
          type="button"
          className={`sp-subtab-btn ${subTab === 'attempts' ? 'active' : ''}`}
          onClick={() => setSubTab('attempts')}
        >
          <Lock size={15} /> Failed Logins &amp; OTP Reports
        </button>
        <button
          type="button"
          className={`sp-subtab-btn ${subTab === 'duplicates' ? 'active' : ''}`}
          onClick={() => setSubTab('duplicates')}
        >
          <Users size={15} /> Duplicate Account Alerts
        </button>
        <button
          type="button"
          className={`sp-subtab-btn ${subTab === 'appeals' ? 'active' : ''}`}
          onClick={() => setSubTab('appeals')}
        >
          <Ban size={15} /> Blocking &amp; Appeals ({pendingAppealsCount})
        </button>
        <button
          type="button"
          className={`sp-subtab-btn ${subTab === 'sessions' ? 'active' : ''}`}
          onClick={() => setSubTab('sessions')}
        >
          <Monitor size={15} /> Active Sessions ({activeSessionCount})
        </button>
        <button
          type="button"
          className={`sp-subtab-btn ${subTab === 'dpdp' ? 'active' : ''}`}
          onClick={() => setSubTab('dpdp')}
        >
          <Settings size={15} /> DPDP Compliance &amp; Requests
        </button>
      </div>

      {feedback && <div className="sp-alert sp-alert-success">{feedback}</div>}

      {subTab === 'overview' && (
        <>
          <div className="sp-stats-grid">
            <div className="sp-stat-box">
              <div className="sp-stat-label">Open High-Risk Alerts</div>
              <div className="sp-stat-value">{highRiskCount}</div>
            </div>
            <div className="sp-stat-box">
              <div className="sp-stat-label">Locked Identifiers</div>
              <div className="sp-stat-value">{lockedCount}</div>
            </div>
            <div className="sp-stat-box">
              <div className="sp-stat-label">Duplicate Alerts</div>
              <div className="sp-stat-value">{duplicateAlerts.length}</div>
            </div>
            <div className="sp-stat-box">
              <div className="sp-stat-label">Pending Appeals</div>
              <div className="sp-stat-value">{pendingAppealsCount}</div>
            </div>
          </div>

          <div className="sp-card">
            <div className="sp-card-header">
              <div>
                <h3>
                  <FileWarning size={18} /> Suspicious Activity &amp; Security Incident History
                </h3>
                <p className="sp-card-subtitle">
                  Automated risk scoring (Low, Medium, High) across login, OTP, and identity events.
                </p>
              </div>
            </div>
            {incidents.length === 0 ? (
              <p className="sp-card-subtitle">No security incidents recorded.</p>
            ) : (
              <div className="sp-table-wrap">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>Incident ID</th>
                      <th>Category</th>
                      <th>Risk Level</th>
                      <th>Details</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {incidents.slice(0, 25).map((inc) => (
                      <tr key={inc.id}>
                        <td>{inc.id}</td>
                        <td>{inc.category}</td>
                        <td>
                          <span
                            className={`sp-badge ${inc.riskLevel === 'High Risk' ? 'sp-badge-red' : inc.riskLevel === 'Medium Risk' ? 'sp-badge-amber' : 'sp-badge-blue'}`}
                          >
                            {inc.riskLevel}
                          </span>
                        </td>
                        <td>{inc.description}</td>
                        <td>
                          <span
                            className={`sp-badge ${inc.status === 'Resolved' ? 'sp-badge-green' : 'sp-badge-amber'}`}
                          >
                            {inc.status}
                          </span>
                        </td>
                        <td>
                          {inc.status !== 'Resolved' && (
                            <button
                              type="button"
                              className="sp-btn sp-btn-outline"
                              onClick={() => handleResolveIncident(inc.id)}
                            >
                              <CheckCircle2 size={14} /> Resolve
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {subTab === 'attempts' && (
        <div className="sp-card">
          <div className="sp-card-header">
            <div>
              <h3>
                <Lock size={18} /> Failed Login Attempts &amp; OTP Failure Reports
              </h3>
              <p className="sp-card-subtitle">
                Rate-limiting locks identifiers after 5 failed attempts for 15 minutes.
              </p>
            </div>
          </div>
          <h4>Login Attempt Tracking</h4>
          <div className="sp-table-wrap" style={{ marginBottom: 20 }}>
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Identifier</th>
                  <th>Attempts</th>
                  <th>Lockout Status</th>
                  <th>Last Attempt</th>
                </tr>
              </thead>
              <tbody>
                {loginReports.length === 0 ? (
                  <tr>
                    <td colSpan={4}>No failed login attempts recorded.</td>
                  </tr>
                ) : (
                  loginReports.map((r) => (
                    <tr key={r.rawKey}>
                      <td>{r.identifier}</td>
                      <td>{r.count}</td>
                      <td>
                        <span
                          className={`sp-badge ${r.locked ? 'sp-badge-red' : 'sp-badge-amber'}`}
                        >
                          {r.locked ? 'Temporarily Locked' : 'Monitoring'}
                        </span>
                      </td>
                      <td>{r.lastAttempt ? new Date(r.lastAttempt).toLocaleString() : '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <h4>OTP Failure Logs</h4>
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Channel</th>
                  <th>Identifier</th>
                  <th>Reason</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {otpFailures.length === 0 ? (
                  <tr>
                    <td colSpan={4}>No OTP failures recorded.</td>
                  </tr>
                ) : (
                  otpFailures.slice(0, 20).map((f) => (
                    <tr key={f.id}>
                      <td>{f.channel.toUpperCase()}</td>
                      <td>{f.identifier}</td>
                      <td>{f.reason}</td>
                      <td>{new Date(f.at).toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'duplicates' && (
        <div className="sp-card">
          <div className="sp-card-header">
            <div>
              <h3>
                <Users size={18} /> Duplicate Account &amp; Identity Alerts
              </h3>
              <p className="sp-card-subtitle">
                Normalized email, mobile, and hashed identity reference collision logs.
              </p>
            </div>
          </div>
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Alert ID</th>
                  <th>Duplicate Type</th>
                  <th>Masked Reference</th>
                  <th>Detected At</th>
                  <th>Action Taken</th>
                </tr>
              </thead>
              <tbody>
                {duplicateAlerts.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No duplicate registration or identity attempts detected.</td>
                  </tr>
                ) : (
                  duplicateAlerts.map((d) => (
                    <tr key={d.id}>
                      <td>{d.id}</td>
                      <td>{d.type}</td>
                      <td>{d.maskedIdentifier}</td>
                      <td>{new Date(d.detectedAt).toLocaleString()}</td>
                      <td>
                        <span className="sp-badge sp-badge-amber">{d.status}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'appeals' && (
        <div className="sp-card">
          <div className="sp-card-header">
            <div>
              <h3>
                <Ban size={18} /> Account Blocking, Suspension &amp; Appeals
              </h3>
              <p className="sp-card-subtitle">
                Suspend or block suspicious accounts without deleting audit records, and review user
                appeals.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleAccountAction}
            className="sp-form-grid"
            style={{ marginBottom: 20 }}
          >
            <div className="sp-field">
              <label>Select User</label>
              <select
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                required
              >
                <option value="">-- Select Managed User --</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email}) — {u.accountStatus || u.status || 'Active'}
                  </option>
                ))}
              </select>
            </div>
            <div className="sp-field">
              <label>Security Action</label>
              <select value={targetStatus} onChange={(e) => setTargetStatus(e.target.value)}>
                <option value="Suspended">Temporarily Suspend</option>
                <option value="Blocked">Block Suspicious Account</option>
                <option value="Active">Reactivate Account</option>
              </select>
            </div>
            <div className="sp-field">
              <label>Reason / Audit Note</label>
              <input
                type="text"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Reason recorded in audit log..."
              />
            </div>
            <div className="sp-field" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="sp-btn sp-btn-danger">
                Apply Security Action
              </button>
            </div>
          </form>

          <h4>User Appeals Queue</h4>
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Appeal ID</th>
                  <th>User</th>
                  <th>Reason &amp; Details</th>
                  <th>Status</th>
                  <th>Decision</th>
                </tr>
              </thead>
              <tbody>
                {appeals.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No appeals submitted.</td>
                  </tr>
                ) : (
                  appeals.map((a) => (
                    <tr key={a.id}>
                      <td>{a.id}</td>
                      <td>{a.userName}</td>
                      <td>
                        <strong>{a.reason}</strong>: {a.details}
                      </td>
                      <td>
                        <span
                          className={`sp-badge ${a.status === 'Approved' ? 'sp-badge-green' : a.status === 'Rejected' ? 'sp-badge-red' : 'sp-badge-amber'}`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td>
                        {a.status === 'Pending Review' && (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="sp-btn sp-btn-primary"
                              onClick={() => handleAppealDecision(a.id, 'Approved')}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className="sp-btn sp-btn-danger"
                              onClick={() => handleAppealDecision(a.id, 'Rejected')}
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'sessions' && (
        <div className="sp-card">
          <div className="sp-card-header">
            <div>
              <h3>
                <Monitor size={18} /> Active Device Sessions Across Platform
              </h3>
              <p className="sp-card-subtitle">Revoke compromised sessions remotely.</p>
            </div>
          </div>
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Device &amp; Browser</th>
                  <th>Login Date</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No sessions recorded.</td>
                  </tr>
                ) : (
                  sessions.slice(0, 30).map((s) => (
                    <tr key={s.sessionId}>
                      <td>
                        {s.userName} ({s.userRole})
                      </td>
                      <td>
                        {s.deviceName} · {s.browser}
                      </td>
                      <td>{new Date(s.loginDate).toLocaleString()}</td>
                      <td>
                        <span
                          className={`sp-badge ${s.status === 'Active' ? 'sp-badge-green' : 'sp-badge-slate'}`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td>
                        {s.status === 'Active' && (
                          <button
                            type="button"
                            className="sp-btn sp-btn-danger"
                            onClick={() => {
                              revokeDeviceSession(s.sessionId);
                              refresh();
                            }}
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'dpdp' && (
        <div className="sp-card">
          <div className="sp-card-header">
            <div>
              <h3>
                <Settings size={18} /> DPDP Compliance Settings &amp; Data Requests
              </h3>
              <p className="sp-card-subtitle">
                {isSuperAdmin
                  ? 'Super Admin privileges active: you may update platform retention & security thresholds.'
                  : 'Read-only policy view. Only Super Admin may modify platform security policy settings.'}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSaveDpdpConfig}
            className="sp-form-grid"
            style={{ marginBottom: 20 }}
          >
            <div className="sp-field">
              <label>OTP Expiry (Minutes)</label>
              <input
                type="number"
                min={1}
                max={15}
                value={dpdpConfig.otpExpiryMinutes}
                disabled={!isSuperAdmin}
                onChange={(e) =>
                  setDpdpConfig({ ...dpdpConfig, otpExpiryMinutes: Number(e.target.value) })
                }
              />
            </div>
            <div className="sp-field">
              <label>Lockout Duration (Minutes)</label>
              <input
                type="number"
                min={5}
                max={60}
                value={dpdpConfig.lockoutMinutes}
                disabled={!isSuperAdmin}
                onChange={(e) =>
                  setDpdpConfig({ ...dpdpConfig, lockoutMinutes: Number(e.target.value) })
                }
              />
            </div>
            <div className="sp-field">
              <label>Inactive Data Retention (Days)</label>
              <input
                type="number"
                min={30}
                max={1825}
                value={dpdpConfig.dataRetentionDays}
                disabled={!isSuperAdmin}
                onChange={(e) =>
                  setDpdpConfig({ ...dpdpConfig, dataRetentionDays: Number(e.target.value) })
                }
              />
            </div>
            {isSuperAdmin && (
              <div className="sp-field" style={{ justifyContent: 'flex-end' }}>
                <button type="submit" className="sp-btn sp-btn-primary">
                  Save Policy Settings
                </button>
              </div>
            )}
          </form>

          <h4>User DPDP Data Access, Correction &amp; Deletion Requests</h4>
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>User</th>
                  <th>Type</th>
                  <th>Details</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {dataRequests.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No DPDP data requests submitted yet.</td>
                  </tr>
                ) : (
                  dataRequests.map((r) => (
                    <tr key={r.id}>
                      <td>{r.id}</td>
                      <td>{r.userName}</td>
                      <td>{r.type}</td>
                      <td>{r.details}</td>
                      <td>
                        <span className="sp-badge sp-badge-amber">{r.status}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
