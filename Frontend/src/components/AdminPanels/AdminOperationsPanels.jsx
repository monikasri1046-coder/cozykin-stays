import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, Download, Lock } from 'lucide-react';
import {
  getManagedUsers,
  updateManagedUser,
  getCategories,
  saveCategoryUpdate,
  adminAddRoom,
  adminDeleteRoom,
  getComplaints,
  updateComplaint,
  getSystemSettings,
  saveSystemSettings,
  getAdminAccounts,
  createAdminAccount,
  toggleAdminActive,
  getChatReportsAdmin,
  resolveChatReport,
  getVideoCallRecordsAdmin,
  getAuditLogs,
  triggerRentReminderNotification,
} from '../../services/adminControlService';
import { getRoomsInventory, getAllBookingsForAdmin } from '../../services/roomBookingService';
import { getUserCheckIns } from '../../services/checkinService';
import { getMatchRequests } from '../../services/matchRequestService';
import { getAllCheckOutRequestsForAdmin } from '../../services/checkoutService';

export function AdminUserManagementPanel({ adminUser }) {
  const [users, setUsers] = useState(() => getManagedUsers());
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [selectedUser, setSelectedUser] = useState(null);

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.mobile.includes(q) ||
      u.id.toLowerCase().includes(q);
    const matchesCat = categoryFilter === 'All' || u.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  const allBookings = getAllBookingsForAdmin();

  return (
    <div>
      <div className="sr-btn-row" style={{ marginBottom: 14 }}>
        <input
          type="text"
          placeholder="Search by name, email, mobile, or User ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            flex: 1,
            minWidth: 220,
            padding: '8px 12px',
            borderRadius: 8,
            border: '1px solid var(--slate-300)',
          }}
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--slate-300)' }}
        >
          <option value="All">All Categories</option>
          <option value="Student">Student</option>
          <option value="Employee">Employee</option>
          <option value="Fresh Graduate">Fresh Graduate</option>
          <option value="Self-Employed">Self-Employed</option>
          <option value="Other">Other</option>
        </select>
      </div>

      <div className="dashboard-table-wrap" style={{ marginBottom: 16 }}>
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>User ID</th>
              <th>Name</th>
              <th>Email / Mobile</th>
              <th>Category</th>
              <th>Verification</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.id}>
                <td>
                  <code>{u.id}</code>
                </td>
                <td>{u.name}</td>
                <td>
                  {u.email}
                  <br />
                  <small>{u.mobile}</small>
                </td>
                <td>{u.category}</td>
                <td>{u.verifiedStatus}</td>
                <td>
                  <span
                    className={`status-pill ${u.status === 'Active' ? 'verified' : 'reported'}`}
                  >
                    {u.status}
                  </span>
                </td>
                <td>
                  <div className="sr-btn-row">
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '4px 8px', fontSize: '0.76rem' }}
                      onClick={() => setSelectedUser(u)}
                    >
                      View
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '4px 8px', fontSize: '0.76rem' }}
                      onClick={() =>
                        setUsers(
                          updateManagedUser(
                            u.id,
                            { status: u.status === 'Active' ? 'Suspended' : 'Active' },
                            adminUser
                          )
                        )
                      }
                    >
                      {u.status === 'Active' ? 'Suspend' : 'Reactivate'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedUser && (
        <div className="info-tile">
          <h3>
            User Details — {selectedUser.name} ({selectedUser.id})
          </h3>
          <p style={{ fontSize: '0.86rem', margin: '6px 0' }}>
            City: <strong>{selectedUser.city}</strong> &bull; DOB:{' '}
            <strong>{selectedUser.dob}</strong> &bull; Bookings:{' '}
            <strong>
              {allBookings.filter((b) => String(b.userId) === String(selectedUser.id)).length}
            </strong>
          </p>
        </div>
      )}
    </div>
  );
}

export function AdminCategoryPanel({ adminUser }) {
  const [categories, setCategories] = useState(() => getCategories());
  return (
    <div className="dashboard-table-wrap">
      <table className="dashboard-table">
        <thead>
          <tr>
            <th>Category</th>
            <th>Age Range</th>
            <th>Eligibility</th>
            <th>Rules</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c.id}>
              <td>
                <strong>{c.name}</strong>
              </td>
              <td>
                {c.minAge}–{c.maxAge} yrs
              </td>
              <td>
                <span className={`status-pill ${c.eligible ? 'verified' : 'reported'}`}>
                  {c.eligible ? 'Enabled' : 'Disabled'}
                </span>
              </td>
              <td>{c.rules}</td>
              <td>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                  onClick={() =>
                    setCategories(saveCategoryUpdate(c.id, { eligible: !c.eligible }, adminUser))
                  }
                >
                  {c.eligible ? 'Disable' : 'Enable'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminRoomManagementPanel({ adminUser }) {
  const [rooms, setRooms] = useState(() => getRoomsInventory());
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [rent, setRent] = useState('');
  const [capacity, setCapacity] = useState('2');
  const [msg, setMsg] = useState({ type: '', text: '' });

  const handleAdd = (e) => {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    if (!title.trim() || !location.trim() || !rent) return;
    const next = adminAddRoom({ title, location, rent, capacity }, adminUser);
    setRooms(next);
    setTitle('');
    setLocation('');
    setRent('');
    setMsg({ type: 'success', text: 'New room added to inventory.' });
  };

  const handleDelete = (roomId) => {
    setMsg({ type: '', text: '' });
    try {
      setRooms(adminDeleteRoom(roomId, adminUser));
      setMsg({ type: 'success', text: 'Room removed.' });
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <div>
      {msg.text && (
        <div
          className={msg.type === 'success' ? 'contact-success' : 'pref-error-banner'}
          style={{ marginBottom: 14 }}
        >
          {msg.type === 'success' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
          <span>{msg.text}</span>
        </div>
      )}

      <form className="co-card" style={{ marginBottom: 18 }} onSubmit={handleAdd}>
        <h3>Add New Room</h3>
        <div className="pref-form-grid">
          <input
            type="text"
            required
            placeholder="Room Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--slate-300)' }}
          />
          <input
            type="text"
            required
            placeholder="Location (e.g. Indiranagar, Bengaluru)"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--slate-300)' }}
          />
          <input
            type="number"
            required
            placeholder="Monthly Rent (₹)"
            value={rent}
            onChange={(e) => setRent(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--slate-300)' }}
          />
          <input
            type="number"
            min="1"
            max="6"
            required
            placeholder="Capacity"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--slate-300)' }}
          />
        </div>
        <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }}>
          Add Room
        </button>
      </form>

      <div className="dashboard-table-wrap">
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Title</th>
              <th>Location</th>
              <th>Rent</th>
              <th>Capacity / Open</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r.id}>
                <td>
                  <code>{r.roomCode}</code>
                </td>
                <td>{r.title}</td>
                <td>{r.location}</td>
                <td>₹{Number(r.rent).toLocaleString('en-IN')}</td>
                <td>
                  {r.availableBeds} / {r.capacity} Open
                </td>
                <td>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{
                      padding: '4px 9px',
                      fontSize: '0.78rem',
                      color: '#dc2626',
                      borderColor: '#dc2626',
                    }}
                    onClick={() => handleDelete(r.id)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminOperationsExtras({ tab, adminUser }) {
  const [complaints, setComplaints] = useState(() => getComplaints());
  const [settings, setSettings] = useState(() => getSystemSettings());
  const [admins, setAdmins] = useState(() => getAdminAccounts());
  const [chatReports, setChatReports] = useState(() => getChatReportsAdmin());
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState('Booking Admin');
  const [msg, setMsg] = useState({ type: '', text: '' });

  if (tab === 'roommate-matching') {
    const requests = getMatchRequests();
    return (
      <div className="dashboard-table-wrap">
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>Request ID</th>
              <th>Sender</th>
              <th>Receiver</th>
              <th>Compatibility</th>
              <th>Mutual Status</th>
            </tr>
          </thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.id}>
                <td>
                  <code>{r.id}</code>
                </td>
                <td>{r.senderName}</td>
                <td>{r.receiverName}</td>
                <td>{r.compatibilityPercentage}%</td>
                <td>{r.mutualMatchStatus}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (tab === 'checkin-management') {
    const checkIns = getUserCheckIns();
    return checkIns.length === 0 ? (
      <p>No check-in records submitted yet.</p>
    ) : (
      <div className="dashboard-table-wrap">
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>Check-in ID</th>
              <th>Booking ID</th>
              <th>Room / Bed</th>
              <th>Date &amp; Time</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {checkIns.map((c) => (
              <tr key={c.checkInId}>
                <td>
                  <code>{c.checkInId}</code>
                </td>
                <td>
                  <code>{c.bookingId}</code>
                </td>
                <td>
                  {c.roomNumber} ({c.allocatedBed})
                </td>
                <td>
                  {c.checkInDate} {c.checkInTime}
                </td>
                <td>
                  <span className="status-pill verified">{c.checkInStatus}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (tab === 'chat-reports') {
    return chatReports.length === 0 ? (
      <p>No reported chat conversations.</p>
    ) : (
      <div className="dashboard-table-wrap">
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>Report ID</th>
              <th>Reported User</th>
              <th>Reason</th>
              <th>Description</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {chatReports.map((r) => (
              <tr key={r.id}>
                <td>
                  <code>{r.id}</code>
                </td>
                <td>{r.reportedUserName}</td>
                <td>{r.reason}</td>
                <td>{r.description || '—'}</td>
                <td>{r.moderationStatus || 'Pending'}</td>
                <td>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                    onClick={() => setChatReports(resolveChatReport(r.id, 'Resolved', adminUser))}
                  >
                    Resolve
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (tab === 'video-calls') {
    const calls = getVideoCallRecordsAdmin();
    return calls.length === 0 ? (
      <p>No video call session records yet.</p>
    ) : (
      <div className="dashboard-table-wrap">
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>Call ID</th>
              <th>Caller / Receiver</th>
              <th>Start Time</th>
              <th>Duration</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {calls.map((c) => (
              <tr key={c.callId}>
                <td>
                  <code>{c.callId}</code>
                </td>
                <td>
                  {c.callerId} → {c.receiverId}
                </td>
                <td>{new Date(c.startTime).toLocaleString()}</td>
                <td>{c.durationSeconds}s</td>
                <td>{c.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (tab === 'payments') {
    const bookings = getAllBookingsForAdmin();
    const checkOuts = getAllCheckOutRequestsForAdmin();
    return (
      <div>
        <div className="sr-btn-row" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              triggerRentReminderNotification('usr-101', 'RM-101', '14,500', '01 Jan 2027');
              setMsg({
                type: 'success',
                text: 'Rent reminder notification dispatched via Module 21.',
              });
            }}
          >
            Send Rent Reminder Notification
          </button>
        </div>
        {msg.text && (
          <div className="contact-success" style={{ marginBottom: 12 }}>
            {msg.text}
          </div>
        )}
        <div className="dashboard-table-wrap">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>User</th>
                <th>Monthly Rent</th>
                <th>Advance Deposit</th>
                <th>Payment Status</th>
                <th>Settlement</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => {
                const co = checkOuts.find((c) => c.bookingId === b.bookingId);
                return (
                  <tr key={b.bookingId}>
                    <td>
                      <code>{b.bookingId}</code>
                    </td>
                    <td>{b.userName}</td>
                    <td>₹{Number(b.rentDetails?.monthlyRent || 0).toLocaleString('en-IN')}</td>
                    <td>
                      ₹{Number(b.depositDetails?.advanceDeposit || 0).toLocaleString('en-IN')}
                    </td>
                    <td>{b.depositDetails?.paymentStatus || 'Pending'}</td>
                    <td>{co ? `Refund ₹${co.refundableDeposit} (${co.settlementStatus})` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (tab === 'complaints') {
    return (
      <div className="dashboard-table-wrap">
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>User</th>
              <th>Category</th>
              <th>Description</th>
              <th>Status</th>
              <th>Update</th>
            </tr>
          </thead>
          <tbody>
            {complaints.map((c) => (
              <tr key={c.id}>
                <td>
                  <code>{c.id}</code>
                </td>
                <td>{c.userName}</td>
                <td>{c.category}</td>
                <td>{c.description}</td>
                <td>
                  <span className="status-pill pending">{c.status}</span>
                </td>
                <td>
                  <select
                    value={c.status}
                    onChange={(e) =>
                      setComplaints(updateComplaint(c.id, { status: e.target.value }, adminUser))
                    }
                    style={{ padding: '4px 8px', borderRadius: 6 }}
                  >
                    {['Pending', 'Under Review', 'In Progress', 'Resolved', 'Rejected'].map(
                      (st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      )
                    )}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (tab === 'reports-analytics') {
    const bookings = getAllBookingsForAdmin();
    const checkIns = getUserCheckIns();
    const checkOuts = getAllCheckOutRequestsForAdmin();
    const exportCsv = () => {
      const rows = [
        ['Metric', 'Value'],
        ['Total Bookings', bookings.length],
        ['Active Check-ins', checkIns.filter((c) => c.checkInStatus === 'Checked In').length],
        ['Completed Check-outs', checkOuts.filter((c) => c.status === 'Completed').length],
      ];
      const csv = rows.map((r) => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'cozykin-analytics-report.csv';
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div>
        <div className="co-info-grid" style={{ marginBottom: 16 }}>
          <div>
            <span>Monthly Bookings</span>
            <strong>{bookings.length}</strong>
          </div>
          <div>
            <span>Active Check-ins</span>
            <strong>{checkIns.filter((c) => c.checkInStatus === 'Checked In').length}</strong>
          </div>
          <div>
            <span>Completed Check-outs</span>
            <strong>{checkOuts.filter((c) => c.status === 'Completed').length}</strong>
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={exportCsv}>
          <Download size={16} /> Export Report (CSV / Excel)
        </button>
      </div>
    );
  }

  if (tab === 'settings') {
    return (
      <form
        className="co-card"
        onSubmit={(e) => {
          e.preventDefault();
          try {
            saveSystemSettings(settings, adminUser);
            setMsg({ type: 'success', text: 'System settings saved & logged in Audit Logs.' });
          } catch (err) {
            setMsg({ type: 'error', text: err.message });
          }
        }}
      >
        {msg.text && (
          <div className="contact-success" style={{ marginBottom: 12 }}>
            {msg.text}
          </div>
        )}
        <div className="pref-form-grid">
          <div className="form-group">
            <label>Minimum Age Eligibility</label>
            <input
              type="number"
              value={settings.minAgeEligibility}
              onChange={(e) =>
                setSettings({ ...settings, minAgeEligibility: Number(e.target.value) })
              }
            />
          </div>
          <div className="form-group">
            <label>Maximum Age Eligibility</label>
            <input
              type="number"
              value={settings.maxAgeEligibility}
              onChange={(e) =>
                setSettings({ ...settings, maxAgeEligibility: Number(e.target.value) })
              }
            />
          </div>
          <div className="form-group">
            <label>Notice Period (Days)</label>
            <input
              type="number"
              value={settings.noticePeriodDays}
              onChange={(e) =>
                setSettings({ ...settings, noticePeriodDays: Number(e.target.value) })
              }
            />
          </div>
          <div className="form-group">
            <label>Rent Reminder (Days Before)</label>
            <input
              type="number"
              value={settings.rentReminderDaysBefore}
              onChange={(e) =>
                setSettings({ ...settings, rentReminderDaysBefore: Number(e.target.value) })
              }
            />
          </div>
        </div>
        <button type="submit" className="btn btn-primary">
          Save Settings
        </button>
      </form>
    );
  }

  if (tab === 'admin-management') {
    if (adminUser?.role !== 'superadmin') {
      return (
        <div className="locked-module-box">
          <Lock size={32} />
          <h3>Super Admin Access Required</h3>
          <p>Only Super Admin can create, edit, or deactivate Admin accounts.</p>
        </div>
      );
    }

    return (
      <div>
        {msg.text && (
          <div className="contact-success" style={{ marginBottom: 12 }}>
            {msg.text}
          </div>
        )}
        <form
          className="co-card"
          style={{ marginBottom: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            try {
              setAdmins(
                createAdminAccount(
                  { name: newAdminName, email: newAdminEmail, role: newAdminRole },
                  adminUser
                )
              );
              setNewAdminName('');
              setNewAdminEmail('');
              setMsg({ type: 'success', text: 'Admin account created.' });
            } catch (err) {
              setMsg({ type: 'error', text: err.message });
            }
          }}
        >
          <h3>Create Admin Account (Super Admin Only)</h3>
          <div className="pref-form-grid">
            <input
              type="text"
              required
              placeholder="Admin Name"
              value={newAdminName}
              onChange={(e) => setNewAdminName(e.target.value)}
              style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--slate-300)' }}
            />
            <input
              type="email"
              required
              placeholder="Admin Email"
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--slate-300)' }}
            />
            <select
              value={newAdminRole}
              onChange={(e) => setNewAdminRole(e.target.value)}
              style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--slate-300)' }}
            >
              {[
                'User Management Admin',
                'Booking Admin',
                'Room Management Admin',
                'Verification Admin',
                'Payment Admin',
                'Support Admin',
              ].map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }}>
            Create Admin
          </button>
        </form>

        <div className="dashboard-table-wrap">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id}>
                  <td>
                    <code>{a.id}</code>
                  </td>
                  <td>{a.name}</td>
                  <td>{a.email}</td>
                  <td>{a.role}</td>
                  <td>
                    <span className={`status-pill ${a.active ? 'verified' : 'reported'}`}>
                      {a.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '4px 9px', fontSize: '0.78rem' }}
                      onClick={() => setAdmins(toggleAdminActive(a.id, adminUser))}
                    >
                      {a.active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (tab === 'audit-logs') {
    const auditLogs = getAuditLogs();
    return auditLogs.length === 0 ? (
      <p>No administrative audit logs recorded yet.</p>
    ) : (
      <div className="dashboard-table-wrap">
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>Log ID</th>
              <th>Admin</th>
              <th>Action</th>
              <th>Record</th>
              <th>Details</th>
              <th>Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {auditLogs.map((l) => (
              <tr key={l.logId}>
                <td>
                  <code>{l.logId}</code>
                </td>
                <td>
                  {l.adminName} ({l.adminId})
                </td>
                <td>{l.action}</td>
                <td>{l.affectedRecord}</td>
                <td>{l.details}</td>
                <td>{new Date(l.timestamp).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return null;
}
