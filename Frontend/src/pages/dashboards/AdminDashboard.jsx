import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ShieldCheck,
  Users,
  Tags,
  Building2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  HeartHandshake,
  ClipboardCheck,
  Flag,
  ScanFace,
  CalendarCheck,
  KeyRound,
  DoorOpen,
  MessageSquareWarning,
  Video,
  CreditCard,
  BarChart3,
  Settings,
  UserCog,
  FileClock,
  Bell,
  Star,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  VERIFICATION_STATUSES,
  getAdminVerificationRecords,
  adminReviewDecision,
} from '../../services/verificationService';
import {
  BOOKING_STATUS,
  getAllBookingsForAdmin,
  adminProcessBooking,
  approveEarlyCheckIn,
} from '../../services/roomBookingService';
import {
  LEAVE_STATUS,
  getAllLeaveRequestsForAdmin,
  adminProcessLeaveRequest,
} from '../../services/leaveRequestService';
import { getDynamicDashboardOverview, appendAuditLog } from '../../services/adminControlService';
import EmergencyLeaveAdmin from '../../components/EmergencyLeave/EmergencyLeaveAdmin';
import SmartReplacementAdmin from '../../components/SmartReplacement/SmartReplacementAdmin';
import CheckOutAdmin from '../../components/CheckOutManagement/CheckOutAdmin';
import ReviewFeedbackAdmin from '../../components/Reviews/ReviewFeedbackAdmin';
import AdminNotifications from '../../components/Notifications/AdminNotifications';
import AdminSecurityManagement from '../../components/SecurityPrivacy/AdminSecurityManagement';
import {
  AdminUserManagementPanel,
  AdminCategoryPanel,
  AdminRoomManagementPanel,
  AdminOperationsExtras,
} from '../../components/AdminPanels/AdminOperationsPanels';
import './Dashboard.css';

const ADMIN_MENU = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'user-management', label: 'User Management', icon: Users },
  { id: 'identity-face-verification', label: 'Verification Management', icon: ScanFace },
  { id: 'category-management', label: 'Category Management', icon: Tags },
  { id: 'room-management', label: 'Room Management', icon: Building2 },
  { id: 'roommate-matching', label: 'Roommate Matching', icon: HeartHandshake },
  { id: 'leave-management', label: 'Leave Management', icon: DoorOpen },
  { id: 'smart-replacement', label: 'Replacement Management', icon: Users },
  { id: 'booking-approvals', label: 'Booking Management', icon: CalendarCheck },
  { id: 'checkin-management', label: 'Check-in Management', icon: KeyRound },
  { id: 'checkout-management', label: 'Check-out Management', icon: ClipboardCheck },
  { id: 'chat-reports', label: 'Chat Reports', icon: MessageSquareWarning },
  { id: 'video-calls', label: 'Video Call Management', icon: Video },
  { id: 'payments', label: 'Payment Management', icon: CreditCard },
  { id: 'review-management', label: 'Reviews & Feedback', icon: Star },
  { id: 'complaints', label: 'Complaints', icon: Flag },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'reports-analytics', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'admin-management', label: 'Admin Management', icon: UserCog },
  { id: 'security-management', label: 'Security Management', icon: ShieldCheck },
  { id: 'audit-logs', label: 'Audit Logs', icon: FileClock },
];

function AdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [overviewStats, setOverviewStats] = useState(() => getDynamicDashboardOverview());
  const [verifications, setVerifications] = useState(() => getAdminVerificationRecords());
  const [filterPendingOnly, setFilterPendingOnly] = useState(false);
  const [selectedRecordId, setSelectedRecordId] = useState(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState('');

  const [bookingRequests, setBookingRequests] = useState(() => getAllBookingsForAdmin());
  const [bookingAdminNotes, setBookingAdminNotes] = useState('');
  const [bookingAdminFeedback, setBookingAdminFeedback] = useState('');

  const [leaveSubTab, setLeaveSubTab] = useState('normal'); // 'normal' | 'emergency'
  const [leaveRequests, setLeaveRequests] = useState(() => getAllLeaveRequestsForAdmin());
  const [leaveRejectionReason, setLeaveRejectionReason] = useState('');
  const [leaveAdminFeedback, setLeaveAdminFeedback] = useState('');

  const handleLeaveDecision = async (requestId, decision) => {
    setLeaveAdminFeedback('');
    try {
      const updated = await adminProcessLeaveRequest({
        requestId,
        decision,
        rejectionReason: leaveRejectionReason,
      });
      setLeaveRequests(updated);
      setLeaveRejectionReason('');
      const target = updated.find((r) => r.requestId === requestId);
      appendAuditLog({
        adminId: user?.id,
        adminName: user?.name,
        action: `Leave ${decision}`,
        affectedRecord: requestId,
        details: target?.status || decision,
      });
      setLeaveAdminFeedback(
        `Leave request ${requestId} updated to: ${target?.status || decision}.`
      );
    } catch (err) {
      setLeaveAdminFeedback(err.message || 'Unable to process leave request.');
    }
  };

  const handleBookingDecision = async (bookingId, decision) => {
    setBookingAdminFeedback('');
    try {
      const updated = await adminProcessBooking({
        bookingId,
        decision,
        adminNotes: bookingAdminNotes,
      });
      setBookingRequests(updated);
      setBookingAdminNotes('');
      const target = updated.find((b) => b.bookingId === bookingId);
      appendAuditLog({
        adminId: user?.id,
        adminName: user?.name,
        action: `Booking ${decision}`,
        affectedRecord: bookingId,
        details: target?.bookingStatus || decision,
      });
      setBookingAdminFeedback(
        `Booking ${bookingId} updated to: ${target?.bookingStatus || decision}.`
      );
    } catch (err) {
      setBookingAdminFeedback(err.message || 'Unable to process booking.');
    }
  };

  const handleLogout = async () => {
    appendAuditLog({
      adminId: user?.id,
      adminName: user?.name,
      action: 'Admin Logout',
      affectedRecord: user?.id,
      details: 'Administrator signed out',
    });
    await logout();
    navigate('/login', { replace: true });
  };

  const filteredVerifications = filterPendingOnly
    ? verifications.filter(
        (r) =>
          r.overallStatus === VERIFICATION_STATUSES.PENDING ||
          r.overallStatus === VERIFICATION_STATUSES.MANUAL_REVIEW
      )
    : verifications;

  const selectedRecord =
    verifications.find((r) => r.id === selectedRecordId) || filteredVerifications[0] || null;

  const handleAdminDecision = async (recordId, decision) => {
    if (decision === 'reject' && !rejectionReasonInput.trim()) {
      setReviewFeedback('Please enter a rejection reason before rejecting.');
      return;
    }
    const updated = await adminReviewDecision(recordId, decision, rejectionReasonInput);
    setVerifications(updated);
    setRejectionReasonInput('');
    appendAuditLog({
      adminId: user?.id,
      adminName: user?.name,
      action: `Verification ${decision}`,
      affectedRecord: recordId,
      details: rejectionReasonInput || 'Reviewed identity/face verification',
    });
    setReviewFeedback(
      decision === 'approve'
        ? 'Verification request approved.'
        : 'Verification request rejected with reason recorded.'
    );
  };

  const selectTab = (tabId) => {
    setActiveTab(tabId);
    setSidebarOpen(false);
    if (tabId === 'overview') setOverviewStats(getDynamicDashboardOverview());
    if (tabId === 'booking-approvals') setBookingRequests(getAllBookingsForAdmin());
    if (tabId === 'leave-management') setLeaveRequests(getAllLeaveRequestsForAdmin());
    if (tabId === 'identity-face-verification') setVerifications(getAdminVerificationRecords());
  };

  return (
    <div className="dashboard-shell">
      <aside className={`dashboard-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div>
          <div className="sidebar-role-badge">
            <ShieldCheck size={15} />
            <span>Admin Panel</span>
          </div>
          <ul className="sidebar-nav-list">
            {ADMIN_MENU.map((item) => {
              const IconComponent = item.icon;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`sidebar-nav-btn ${activeTab === item.id ? 'active' : ''}`}
                    onClick={() => selectTab(item.id)}
                  >
                    <IconComponent size={17} />
                    <span>{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <button type="button" className="sidebar-logout-btn" onClick={handleLogout}>
          <LogOut size={17} />
          <span>Logout</span>
        </button>
      </aside>

      <div className="dashboard-main">
        <div className="dashboard-topbar">
          <div className="dashboard-topbar-left">
            <button
              type="button"
              className="mobile-sidebar-toggle"
              aria-label="Toggle admin menu"
              onClick={() => setSidebarOpen((prev) => !prev)}
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div>
              <h1>Admin Dashboard — {user?.name || 'Administrator'}</h1>
              <p>Centralized Cozykin Stays control panel connected to all platform modules.</p>
            </div>
          </div>

          <div className="dashboard-topbar-right">
            <div className="dashboard-user-pill">
              <div className="dashboard-user-avatar">
                <ShieldCheck size={17} />
              </div>
              <div className="dashboard-user-meta">
                <strong>{user?.name}</strong>
                <span>{user?.role}</span>
              </div>
            </div>
            <button type="button" className="header-logout-btn" onClick={handleLogout}>
              <LogOut size={16} />
              <span>Logout</span>
            </button>
          </div>
        </div>

        <div className="dashboard-stats-grid">
          <div className="stat-card">
            <div className="stat-icon-box navy">
              <Users size={22} />
            </div>
            <div>
              <div className="stat-label">Registered Users</div>
              <div className="stat-value">{overviewStats.totalRegisteredUsers}</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box">
              <Building2 size={22} />
            </div>
            <div>
              <div className="stat-label">Rooms (Avail / Total)</div>
              <div className="stat-value">
                {overviewStats.availableRooms} / {overviewStats.totalRooms}
              </div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box amber">
              <Clock size={22} />
            </div>
            <div>
              <div className="stat-label">Pending Verifications</div>
              <div className="stat-value">{overviewStats.pendingVerifications}</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box">
              <CheckCircle2 size={22} />
            </div>
            <div>
              <div className="stat-label">Total Bookings</div>
              <div className="stat-value">{overviewStats.totalBookings}</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box red">
              <AlertTriangle size={22} />
            </div>
            <div>
              <div className="stat-label">Pending Complaints</div>
              <div className="stat-value">{overviewStats.pendingComplaints}</div>
            </div>
          </div>
        </div>

        <div className="dashboard-panel">
          {activeTab === 'overview' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Platform Overview (Dynamic Live Metrics)</h2>
              </div>
              <div className="co-info-grid" style={{ marginBottom: 20 }}>
                <div>
                  <span>Students / Employees</span>
                  <strong>
                    {overviewStats.totalStudents} / {overviewStats.totalEmployees}
                  </strong>
                </div>
                <div>
                  <span>Verified Users</span>
                  <strong>{overviewStats.totalVerifiedUsers}</strong>
                </div>
                <div>
                  <span>Active Memberships</span>
                  <strong>{overviewStats.activeMemberships}</strong>
                </div>
                <div>
                  <span>Pending Leaves (Normal / Emg)</span>
                  <strong>
                    {overviewStats.pendingLeaveRequests} / {overviewStats.emergencyLeaveRequests}
                  </strong>
                </div>
                <div>
                  <span>Pending Replacements</span>
                  <strong>{overviewStats.pendingReplacementRequests}</strong>
                </div>
                <div>
                  <span>Completed Check-outs</span>
                  <strong>{overviewStats.completedCheckOuts}</strong>
                </div>
                <div>
                  <span>Total Revenue</span>
                  <strong>₹{overviewStats.totalRevenue.toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span>Total Reviews</span>
                  <strong>{overviewStats.totalReviews}</strong>
                </div>
              </div>

              <h3 style={{ fontSize: '1rem', marginBottom: 10 }}>Recent Bookings</h3>
              {overviewStats.recentBookings.length === 0 ? (
                <p className="myroom-muted-note">No bookings recorded yet.</p>
              ) : (
                <div className="dashboard-table-wrap">
                  <table className="dashboard-table">
                    <thead>
                      <tr>
                        <th>Booking ID</th>
                        <th>User</th>
                        <th>Room</th>
                        <th>Joining</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overviewStats.recentBookings.map((b) => (
                        <tr key={b.bookingId}>
                          <td>
                            <code>{b.bookingId}</code>
                          </td>
                          <td>{b.userName}</td>
                          <td>{b.roomCode}</td>
                          <td>{b.joiningDate}</td>
                          <td>
                            <span className="status-pill pending">{b.bookingStatus}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {activeTab === 'user-management' && (
            <>
              <div className="dashboard-panel-header">
                <h2>User Management</h2>
              </div>
              <AdminUserManagementPanel adminUser={user} />
            </>
          )}

          {activeTab === 'identity-face-verification' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Verification Management (Age, Identity &amp; Face)</h2>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setFilterPendingOnly((prev) => !prev)}
                >
                  {filterPendingOnly ? 'Show All Requests' : 'Filter Pending & Manual Review'}
                </button>
              </div>
              {reviewFeedback && (
                <div className="contact-success" style={{ marginBottom: 16 }}>
                  <CheckCircle2 size={17} />
                  <span>{reviewFeedback}</span>
                </div>
              )}
              <div className="dashboard-table-wrap" style={{ marginBottom: 22 }}>
                <table className="dashboard-table">
                  <thead>
                    <tr>
                      <th>User Name</th>
                      <th>User ID</th>
                      <th>Identity</th>
                      <th>Face</th>
                      <th>Overall</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredVerifications.map((rec) => (
                      <tr key={rec.id}>
                        <td>{rec.userName}</td>
                        <td>{rec.userId}</td>
                        <td>{rec.identityStatus}</td>
                        <td>{rec.faceStatus}</td>
                        <td>
                          <span className="status-pill pending">{rec.overallStatus}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                            onClick={() => setSelectedRecordId(rec.id)}
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {selectedRecord && (
                <div className="info-tile">
                  <h3>
                    Manual Review — {selectedRecord.userName} ({selectedRecord.userId})
                  </h3>
                  <p style={{ marginBottom: 8 }}>
                    Document: <strong>{selectedRecord.documentType}</strong>
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    <input
                      type="text"
                      placeholder="Rejection reason or remarks..."
                      value={rejectionReasonInput}
                      onChange={(e) => setRejectionReasonInput(e.target.value)}
                      style={{
                        flex: 1,
                        minWidth: 220,
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--slate-300)',
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleAdminDecision(selectedRecord.id, 'approve')}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ borderColor: '#dc2626', color: '#dc2626' }}
                      onClick={() => handleAdminDecision(selectedRecord.id, 'reject')}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'category-management' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Category Management</h2>
              </div>
              <AdminCategoryPanel adminUser={user} />
            </>
          )}

          {activeTab === 'room-management' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Room Management</h2>
              </div>
              <AdminRoomManagementPanel adminUser={user} />
            </>
          )}

          {activeTab === 'leave-management' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Leave Management (Normal &amp; Emergency)</h2>
              </div>
              <div className="match-filter-tabs">
                <button
                  type="button"
                  className={`match-tab-btn ${leaveSubTab === 'normal' ? 'active' : ''}`}
                  onClick={() => setLeaveSubTab('normal')}
                >
                  Normal Leave ({leaveRequests.length})
                </button>
                <button
                  type="button"
                  className={`match-tab-btn ${leaveSubTab === 'emergency' ? 'active' : ''}`}
                  onClick={() => setLeaveSubTab('emergency')}
                >
                  Emergency Leave (Prioritized)
                </button>
              </div>
              {leaveSubTab === 'emergency' ? (
                <EmergencyLeaveAdmin adminUser={user} />
              ) : (
                <>
                  {leaveAdminFeedback && (
                    <div className="contact-success" style={{ marginBottom: 14 }}>
                      {leaveAdminFeedback}
                    </div>
                  )}
                  <input
                    type="text"
                    placeholder="Rejection reason (required if rejecting)..."
                    value={leaveRejectionReason}
                    onChange={(e) => setLeaveRejectionReason(e.target.value)}
                    style={{
                      width: '100%',
                      maxWidth: 420,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--slate-300)',
                      marginBottom: 12,
                    }}
                  />
                  {leaveRequests.length === 0 ? (
                    <p>No normal leave requests submitted yet.</p>
                  ) : (
                    <div className="dashboard-table-wrap">
                      <table className="dashboard-table">
                        <thead>
                          <tr>
                            <th>ID</th>
                            <th>User</th>
                            <th>Room</th>
                            <th>Leaving</th>
                            <th>Notice</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {leaveRequests.map((req) => (
                            <tr key={req.requestId}>
                              <td>
                                <code>{req.requestId}</code>
                              </td>
                              <td>{req.userName}</td>
                              <td>{req.roomNumber}</td>
                              <td>{req.expectedLeavingDate}</td>
                              <td>{req.noticePeriodDays}d</td>
                              <td>
                                <span className="status-pill pending">{req.status}</span>
                              </td>
                              <td>
                                {req.status === LEAVE_STATUS.PENDING_ADMIN ? (
                                  <div className="sr-btn-row">
                                    <button
                                      type="button"
                                      className="btn btn-primary"
                                      style={{ padding: '4px 9px', fontSize: '0.78rem' }}
                                      onClick={() => handleLeaveDecision(req.requestId, 'approve')}
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-outline"
                                      style={{
                                        padding: '4px 9px',
                                        fontSize: '0.78rem',
                                        color: '#dc2626',
                                      }}
                                      onClick={() => handleLeaveDecision(req.requestId, 'reject')}
                                    >
                                      Reject
                                    </button>
                                  </div>
                                ) : (
                                  req.adminDecision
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
            </>
          )}

          {activeTab === 'smart-replacement' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Replacement Management (Module 19)</h2>
              </div>
              <SmartReplacementAdmin />
            </>
          )}

          {activeTab === 'booking-approvals' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Booking Management</h2>
              </div>
              {bookingAdminFeedback && (
                <div className="contact-success" style={{ marginBottom: 14 }}>
                  {bookingAdminFeedback}
                </div>
              )}
              <input
                type="text"
                placeholder="Optional admin approval/rejection note..."
                value={bookingAdminNotes}
                onChange={(e) => setBookingAdminNotes(e.target.value)}
                style={{
                  width: '100%',
                  maxWidth: 420,
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--slate-300)',
                  marginBottom: 12,
                }}
              />
              {bookingRequests.length === 0 ? (
                <p>No room booking requests submitted yet.</p>
              ) : (
                <div className="dashboard-table-wrap">
                  <table className="dashboard-table">
                    <thead>
                      <tr>
                        <th>Booking ID</th>
                        <th>User</th>
                        <th>Room</th>
                        <th>Joining</th>
                        <th>Duration</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bookingRequests.map((bkg) => (
                        <tr key={bkg.bookingId}>
                          <td>
                            <code>{bkg.bookingId}</code>
                          </td>
                          <td>{bkg.userName}</td>
                          <td>
                            {bkg.roomCode} &bull; {bkg.roomTitle}
                          </td>
                          <td>{bkg.joiningDate}</td>
                          <td>{bkg.stayDurationMonths} mo</td>
                          <td>
                            <span className="status-pill pending">{bkg.bookingStatus}</span>
                          </td>
                          <td>
                            {bkg.bookingStatus === BOOKING_STATUS.PENDING_ADMIN ? (
                              <div className="sr-btn-row">
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  style={{ padding: '4px 9px', fontSize: '0.78rem' }}
                                  onClick={() => handleBookingDecision(bkg.bookingId, 'approve')}
                                >
                                  Approve &amp; Verify
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline"
                                  style={{
                                    padding: '4px 9px',
                                    fontSize: '0.78rem',
                                    color: '#dc2626',
                                  }}
                                  onClick={() => handleBookingDecision(bkg.bookingId, 'reject')}
                                >
                                  Reject
                                </button>
                              </div>
                            ) : bkg.bookingStatus === BOOKING_STATUS.CONFIRMED &&
                              !bkg.earlyCheckInApproved ? (
                              <button
                                type="button"
                                className="btn btn-outline"
                                style={{ padding: '4px 9px', fontSize: '0.78rem' }}
                                onClick={() => {
                                  setBookingRequests(approveEarlyCheckIn(bkg.bookingId));
                                  setBookingAdminFeedback(
                                    `Early check-in approved for ${bkg.bookingId}.`
                                  );
                                }}
                              >
                                Allow Early Check-In
                              </button>
                            ) : (
                              'Processed'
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

          {activeTab === 'checkout-management' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Check-out Management (Module 20)</h2>
              </div>
              <CheckOutAdmin />
            </>
          )}

          {activeTab === 'review-management' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Reviews &amp; Feedback (Module 22)</h2>
              </div>
              <ReviewFeedbackAdmin />
            </>
          )}

          {activeTab === 'notifications' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Notification Management (Module 21)</h2>
              </div>
              <AdminNotifications />
            </>
          )}

          {[
            'roommate-matching',
            'checkin-management',
            'chat-reports',
            'video-calls',
            'payments',
            'complaints',
            'reports-analytics',
            'settings',
            'admin-management',
            'audit-logs',
          ].includes(activeTab) && (
            <>
              <div className="dashboard-panel-header">
                <h2>{ADMIN_MENU.find((m) => m.id === activeTab)?.label}</h2>
              </div>
              <AdminOperationsExtras tab={activeTab} adminUser={user} />
            </>
          )}

          {activeTab === 'security-management' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Security &amp; DPDP Privacy Management</h2>
              </div>
              <AdminSecurityManagement currentUser={user} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default AdminDashboard;
