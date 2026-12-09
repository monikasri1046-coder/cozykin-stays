import React, { useState } from 'react';
import {
  Bell,
  CheckCheck,
  Trash2,
  ArrowRight,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import {
  getUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  getNotificationPreferences,
  saveNotificationPreferences,
} from '../../services/notificationService';
import './Notifications.css';

export function NotificationPreferencesPanel({ userId }) {
  const [prefs, setPrefs] = useState(() => getNotificationPreferences(userId));
  const [savedMsg, setSavedMsg] = useState('');

  const handleToggle = (field) => {
    const next = { ...prefs, [field]: !prefs[field] };
    setPrefs(next);
    saveNotificationPreferences(userId, next);
    setSavedMsg('Notification preferences saved.');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  return (
    <div className="notif-prefs-card">
      <h3>Notification Channel &amp; Alert Preferences</h3>
      {savedMsg && (
        <div className="contact-success" style={{ marginBottom: 12 }}>
          <CheckCircle2 size={16} />
          <span>{savedMsg}</span>
        </div>
      )}

      <div className="notif-prefs-grid">
        <label className="notif-pref-item">
          <input
            type="checkbox"
            checked={prefs.emailEnabled}
            onChange={() => handleToggle('emailEnabled')}
          />
          <div>
            <strong>Email Notifications</strong>
            <span>Receive booking, match, and checkout updates via email.</span>
          </div>
        </label>

        <label className="notif-pref-item">
          <input
            type="checkbox"
            checked={prefs.smsEnabled}
            onChange={() => handleToggle('smsEnabled')}
          />
          <div>
            <strong>SMS Notifications</strong>
            <span>Receive urgent updates and reminders on your mobile.</span>
          </div>
        </label>

        <label className="notif-pref-item">
          <input
            type="checkbox"
            checked={prefs.pushEnabled}
            onChange={() => handleToggle('pushEnabled')}
          />
          <div>
            <strong>Push Notifications</strong>
            <span>In-app real-time alerts in your Notification Center.</span>
          </div>
        </label>

        <label className="notif-pref-item">
          <input
            type="checkbox"
            checked={prefs.rentReminders}
            onChange={() => handleToggle('rentReminders')}
          />
          <div>
            <strong>Rent Reminders</strong>
            <span>Upcoming and overdue rent payment reminders.</span>
          </div>
        </label>
      </div>

      <div className="notif-security-lock">
        <Lock size={15} />
        <span>
          Security notifications (<strong>OTP</strong> and <strong>Verification Status</strong>) are
          mandatory and cannot be disabled.
        </span>
      </div>
    </div>
  );
}

function NotificationCenter({ userId, onNavigateTab, onUnreadChange }) {
  const [notifications, setNotifications] = useState(() => getUserNotifications(userId));
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'

  const refresh = () => {
    const latest = getUserNotifications(userId);
    setNotifications(latest);
    onUnreadChange?.(latest.filter((n) => !n.read).length);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <div className="notif-center-wrap">
      <div className="notif-topbar">
        <div className="notif-count-group">
          <span className="notif-unread-pill">
            <Bell size={14} /> {unreadCount} Unread
          </span>
          <div className="match-filter-tabs" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`match-tab-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              className={`match-tab-btn ${filter === 'unread' ? 'active' : ''}`}
              onClick={() => setFilter('unread')}
            >
              Unread ({unreadCount})
            </button>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-outline"
          disabled={unreadCount === 0}
          onClick={() => {
            markAllNotificationsRead(userId);
            refresh();
          }}
        >
          <CheckCheck size={16} />
          <span>Mark All as Read</span>
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="info-tile">
          <p>
            No {filter === 'unread' ? 'unread ' : ''}notifications right now. Events from
            registration, matching, chat, bookings, leave, and check-out will appear here
            automatically.
          </p>
        </div>
      ) : (
        <div className="notif-list">
          {visible.map((n) => (
            <div key={n.id} className={`notif-card ${n.read ? 'read' : 'unread'}`}>
              <div className="notif-card-main">
                <div className="notif-card-title-row">
                  <h4>{n.title}</h4>
                  {!n.read && <span className="notif-new-badge">New</span>}
                  <span className="notif-cat-badge">{n.category || n.type}</span>
                </div>
                <p className="notif-card-msg">{n.message}</p>
                <div className="notif-card-meta">
                  <span>{new Date(n.createdAt).toLocaleString()}</span>
                  {n.relatedModule && <span>&bull; {n.relatedModule}</span>}
                  {n.channels?.length > 0 && (
                    <span>&bull; {n.channels.join(', ').toUpperCase()}</span>
                  )}
                </div>
              </div>

              <div className="notif-card-actions">
                {n.actionTab && onNavigateTab && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                    onClick={() => {
                      markNotificationRead(n.id);
                      refresh();
                      onNavigateTab(n.actionTab);
                    }}
                  >
                    <span>Open</span>
                    <ArrowRight size={13} />
                  </button>
                )}
                {!n.read && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                    onClick={() => {
                      markNotificationRead(n.id);
                      refresh();
                    }}
                  >
                    Mark Read
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '6px 9px', color: '#dc2626', borderColor: '#fecaca' }}
                  aria-label="Delete notification"
                  onClick={() => {
                    deleteNotification(n.id);
                    refresh();
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default NotificationCenter;
