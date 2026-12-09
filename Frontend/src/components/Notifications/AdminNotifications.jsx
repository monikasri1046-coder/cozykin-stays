import React, { useState } from 'react';
import { Send, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  DELIVERY_STATUS,
  getAllNotificationsAdmin,
  getDeliveryLogsAdmin,
  getTemplatesAdmin,
  updateTemplateAdmin,
  retryFailedNotification,
  sendAnnouncementAdmin,
} from '../../services/notificationService';
import './Notifications.css';

function AdminNotifications() {
  const [subTab, setSubTab] = useState('all'); // 'all' | 'announce' | 'templates' | 'logs'
  const [notifications, setNotifications] = useState(() => getAllNotificationsAdmin());
  const [logs, setLogs] = useState(() => getDeliveryLogsAdmin());
  const [templates, setTemplates] = useState(() => getTemplatesAdmin());
  const [catFilter, setCatFilter] = useState('All');

  // Announcement state
  const [targetUserId, setTargetUserId] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const categories = ['All', ...new Set(Object.values(templates).map((t) => t.category))];
  const filteredNotifs = notifications.filter((n) =>
    catFilter === 'All' ? true : n.category === catFilter
  );

  const handleSendAnnouncement = (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      sendAnnouncementAdmin({
        targetUserId: targetUserId.trim() || null,
        title: annTitle,
        message: annMessage,
      });
      setNotifications(getAllNotificationsAdmin());
      setLogs(getDeliveryLogsAdmin());
      setAnnTitle('');
      setAnnMessage('');
      setTargetUserId('');
      setFeedback({ type: 'success', text: 'Announcement dispatched and logged.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="notif-admin-wrap">
      {feedback.text && (
        <div
          className={feedback.type === 'success' ? 'contact-success' : 'pref-error-banner'}
          style={{ marginBottom: 14 }}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="match-filter-tabs">
        <button
          type="button"
          className={`match-tab-btn ${subTab === 'all' ? 'active' : ''}`}
          onClick={() => {
            setSubTab('all');
            setNotifications(getAllNotificationsAdmin());
          }}
        >
          All Notifications ({notifications.length})
        </button>
        <button
          type="button"
          className={`match-tab-btn ${subTab === 'announce' ? 'active' : ''}`}
          onClick={() => setSubTab('announce')}
        >
          Send Announcement
        </button>
        <button
          type="button"
          className={`match-tab-btn ${subTab === 'templates' ? 'active' : ''}`}
          onClick={() => setSubTab('templates')}
        >
          Templates
        </button>
        <button
          type="button"
          className={`match-tab-btn ${subTab === 'logs' ? 'active' : ''}`}
          onClick={() => {
            setSubTab('logs');
            setLogs(getDeliveryLogsAdmin());
          }}
        >
          Delivery Logs ({logs.length})
        </button>
      </div>

      {subTab === 'all' && (
        <>
          <div style={{ marginBottom: 12 }}>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid var(--slate-300)' }}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  Category: {c}
                </option>
              ))}
            </select>
          </div>

          {filteredNotifs.length === 0 ? (
            <p>No notifications recorded yet.</p>
          ) : (
            <div className="dashboard-table-wrap">
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Recipient</th>
                    <th>Channels</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredNotifs.map((n) => (
                    <tr key={n.id}>
                      <td>
                        <code>{n.id}</code>
                      </td>
                      <td>{n.title}</td>
                      <td>{n.category}</td>
                      <td>{n.targetUserId || n.targetRole}</td>
                      <td>{(n.channels || []).join(', ').toUpperCase()}</td>
                      <td>
                        <span
                          className={`status-pill ${
                            n.status === DELIVERY_STATUS.FAILED ? 'reported' : 'verified'
                          }`}
                        >
                          {n.status}
                        </span>
                      </td>
                      <td>
                        {n.status === DELIVERY_STATUS.FAILED ? (
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '4px 9px', fontSize: '0.78rem' }}
                            onClick={() => {
                              retryFailedNotification(n.id);
                              setNotifications(getAllNotificationsAdmin());
                            }}
                          >
                            <RefreshCw size={13} /> Retry
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {subTab === 'announce' && (
        <form className="co-card" onSubmit={handleSendAnnouncement}>
          <h3>Send Announcement</h3>
          <div className="pref-form-grid">
            <div className="form-group">
              <label>Recipient User ID (leave blank for All Users)</label>
              <input
                type="text"
                placeholder="e.g. usr-101 or blank for all"
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Announcement Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Scheduled Maintenance Notice"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
              />
            </div>
          </div>
          <div className="form-group">
            <label>Message *</label>
            <textarea
              rows={3}
              required
              placeholder="Write your announcement..."
              value={annMessage}
              onChange={(e) => setAnnMessage(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            <Send size={15} /> Send Announcement
          </button>
        </form>
      )}

      {subTab === 'templates' && (
        <div className="match-requests-list">
          {Object.values(templates).map((tpl) => (
            <div key={tpl.type} className="info-tile">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <strong>
                  {tpl.type} ({tpl.category})
                </strong>
                <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                  Channels: {tpl.channels.join(', ').toUpperCase()}
                </span>
              </div>
              <input
                type="text"
                value={tpl.title}
                onChange={(e) => {
                  const next = updateTemplateAdmin(tpl.type, { title: e.target.value });
                  setTemplates(next);
                }}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--slate-300)',
                  marginBottom: 6,
                }}
              />
              <input
                type="text"
                value={tpl.body}
                onChange={(e) => {
                  const next = updateTemplateAdmin(tpl.type, { body: e.target.value });
                  setTemplates(next);
                }}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--slate-300)',
                }}
              />
            </div>
          ))}
        </div>
      )}

      {subTab === 'logs' && (
        <div className="dashboard-table-wrap">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>Log ID</th>
                <th>Type</th>
                <th>Channel</th>
                <th>Recipient</th>
                <th>Status</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.logId}>
                  <td>
                    <code>{l.logId}</code>
                  </td>
                  <td>{l.type}</td>
                  <td>{l.channel}</td>
                  <td>{l.recipient}</td>
                  <td>
                    <span
                      className={`status-pill ${
                        l.status === DELIVERY_STATUS.FAILED ? 'reported' : 'verified'
                      }`}
                    >
                      {l.status}
                    </span>
                  </td>
                  <td>{new Date(l.timestamp).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default AdminNotifications;
