import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  User,
  ShieldCheck,
  Sliders,
  Users,
  HeartHandshake,
  MessageSquare,
  Search,
  CalendarCheck,
  BedDouble,
  DoorOpen,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  Clock,
  Save,
  Edit3,
  RefreshCw,
  RotateCcw,
  AlertCircle,
  Lock,
  Sparkles,
  AlertTriangle,
  Star,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  VERIFICATION_STATUSES,
  getVerificationState,
  getVerificationUserContext,
} from '../../services/verificationService';
import {
  DEFAULT_USER_PREFERENCES,
  getSavedUserPreferences,
  saveUserPreferences,
} from '../../services/roommatePreferencesService';
import {
  MATCH_STATUS,
  MUTUAL_MATCH_STATUS,
  getMatchRequests,
  respondToMatchRequest,
  cancelMatchRequest,
  hasConfirmedMutualMatch,
} from '../../services/matchRequestService';
import FindRoommateSection from '../../components/FindRoommateSection/FindRoommateSection';
import FindRoomSection from '../../components/FindRoomSection/FindRoomSection';
import BookingManagement from '../../components/BookingManagement/BookingManagement';
import CheckInManagement from '../../components/CheckInManagement/CheckInManagement';
import MyRoomDashboard from '../../components/MyRoomDashboard/MyRoomDashboard';
import EmergencyLeaveUser from '../../components/EmergencyLeave/EmergencyLeaveUser';
import SmartReplacementFlow from '../../components/SmartReplacement/SmartReplacementFlow';
import CheckOutUser from '../../components/CheckOutManagement/CheckOutUser';
import ReviewFeedbackUser from '../../components/Reviews/ReviewFeedbackUser';
import NotificationCenter, {
  NotificationPreferencesPanel,
} from '../../components/Notifications/NotificationCenter';
import ChatSystem from '../../components/ChatSystem/ChatSystem';
import {
  BOOKING_STATUS,
  getUserBookings,
  cancelUserBooking,
} from '../../services/roomBookingService';
import { getUserCheckIns } from '../../services/checkinService';
import {
  getUserLeaveRequests,
  submitLeaveRequest,
  submitRoommateReplacementResponse,
  confirmReplacementCandidate,
  completeScheduledCheckOut,
  LEAVE_STATUS,
  REQUIRED_NOTICE_DAYS,
  calculateNoticePeriodDays,
} from '../../services/leaveRequestService';
import { getUnreadCount } from '../../services/notificationService';
import UserSecurityPrivacyCenter from '../../components/SecurityPrivacy/UserSecurityPrivacyCenter';
import './Dashboard.css';

const MENU_ITEMS = [
  { id: 'dashboard-home', label: 'Dashboard Home', icon: LayoutDashboard },
  { id: 'my-profile', label: 'My Profile', icon: User },
  { id: 'verification', label: 'Identity & Face Verification', icon: ShieldCheck },
  { id: 'my-preferences', label: 'My Preferences', icon: Sliders },
  { id: 'find-roommates', label: 'Find Roommates', icon: Users },
  { id: 'matches-requests', label: 'My Matches & Requests', icon: HeartHandshake },
  { id: 'messages-calls', label: 'Messages & Video Calls', icon: MessageSquare },
  { id: 'find-rooms', label: 'Find Rooms', icon: Search },
  { id: 'my-bookings', label: 'My Bookings', icon: CalendarCheck },
  { id: 'my-room', label: 'My Room', icon: BedDouble },
  { id: 'leave-requests', label: 'Leave & Replacement Requests', icon: DoorOpen },
  { id: 'emergency-leave', label: 'Emergency Leave Request', icon: AlertTriangle },
  { id: 'smart-replacement', label: 'Smart Replacement Matching', icon: Users },
  { id: 'checkout', label: 'Check-out & Stay History', icon: LogOut },
  { id: 'reviews', label: 'Review & Feedback', icon: Star },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function validatePreferences(prefs) {
  const errs = {};
  if (!prefs.budgetMin || Number(prefs.budgetMin) <= 0) {
    errs.budgetRange = 'Please enter a valid minimum and maximum monthly budget.';
  } else if (!prefs.budgetMax || Number(prefs.budgetMax) < Number(prefs.budgetMin)) {
    errs.budgetRange = 'Maximum budget must be greater than or equal to minimum budget.';
  }
  if (!prefs.preferredLocation.trim()) errs.preferredLocation = 'Preferred location is required.';
  if (!prefs.roomSharingPreference)
    errs.roomSharingPreference = 'Please select room sharing preference.';
  if (!prefs.bathroomPreference) errs.bathroomPreference = 'Please select bathroom preference.';
  if (!prefs.acPreference) errs.acPreference = 'Please select AC preference.';
  if (!prefs.sleepingTime) errs.sleepingTime = 'Please select sleeping time.';
  if (!prefs.wakeUpTime) errs.wakeUpTime = 'Please select wake-up time.';
  if (!prefs.foodHabits) errs.foodHabits = 'Please select your food habits.';
  if (!prefs.smokingPreference) errs.smokingPreference = 'Please select your smoking preference.';
  if (!prefs.drinkingPreference)
    errs.drinkingPreference = 'Please select your drinking preference.';
  if (!prefs.cleanliness) errs.cleanliness = 'Please select cleanliness preference.';
  if (!prefs.noisePreference) errs.noisePreference = 'Please select noise preference.';
  if (!prefs.visitors) errs.visitors = 'Please select visitors preference.';
  if (!prefs.pets) errs.pets = 'Please select pets preference.';
  if (!prefs.workSchedule) errs.workSchedule = 'Please select work schedule.';
  return errs;
}

function getStatusPillClass(status) {
  if (status === VERIFICATION_STATUSES.VERIFIED || status === 'Verified') return 'verified';
  if (status === VERIFICATION_STATUSES.REJECTED) return 'reported';
  if (status === VERIFICATION_STATUSES.MANUAL_REVIEW) return 'manual';
  if (status === VERIFICATION_STATUSES.PENDING) return 'pending';
  return 'neutral';
}

function UserDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const isValidTab = (tabId) => MENU_ITEMS.some((item) => item.id === tabId);
  const [activeTab, setActiveTab] = useState(() =>
    requestedTab && isValidTab(requestedTab) ? requestedTab : 'dashboard-home'
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (requestedTab && isValidTab(requestedTab)) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);

  // Module 10: Match Requests & Two-Way Mutual Match state
  const [matchRequests, setMatchRequests] = useState(() => getMatchRequests(user?.id, user?.name));
  const [matchFilter, setMatchFilter] = useState('all'); // 'all' | 'pending' | 'accepted' | 'rejected'
  const [matchNotice, setMatchNotice] = useState('');
  const [userBookings, setUserBookings] = useState(() => getUserBookings(user?.id));
  const [selectedBookingRoomId, setSelectedBookingRoomId] = useState(null);
  const [userCheckIns, setUserCheckIns] = useState(() => getUserCheckIns(user?.id));
  const [activeCheckInBooking, setActiveCheckInBooking] = useState(null);

  const [leaveRequests, setLeaveRequests] = useState(() => getUserLeaveRequests(user?.id));
  const [leaveContext, setLeaveContext] = useState(null);
  const [leaveDate, setLeaveDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveNotes, setLeaveNotes] = useState('');
  const [leaveFeedback, setLeaveFeedback] = useState({ type: '', text: '' });
  const [unreadNotifCount, setUnreadNotifCount] = useState(() => getUnreadCount(user?.id));
  // My Preferences & Lifestyle Preferences state (persisted in localStorage for compatibility scoring)
  const initialSavedPrefs = getSavedUserPreferences(user?.id);
  const [preferenceForm, setPreferenceForm] = useState(
    () => initialSavedPrefs || DEFAULT_USER_PREFERENCES
  );
  const [savedPreferences, setSavedPreferences] = useState(() => initialSavedPrefs);
  const [isEditingPreferences, setIsEditingPreferences] = useState(() => !initialSavedPrefs);
  const [preferenceErrors, setPreferenceErrors] = useState({});
  const [preferenceFeedback, setPreferenceFeedback] = useState({ type: '', text: '' });

  const verificationState = getVerificationState();
  const verificationUserCtx = getVerificationUserContext();

  const emailStatus = verificationUserCtx?.otpVerified ? 'Verified' : 'Pending';
  const mobileStatus = verificationUserCtx?.otpVerified ? 'Verified' : 'Pending';
  const identityStatus = verificationState.identity.status;
  const faceStatus = verificationState.face.status;

  // Calculate profile completion percentage from available user & verification fields
  const completionChecks = [
    Boolean(user?.name),
    Boolean(user?.email),
    Boolean(user?.mobile),
    Boolean(user?.category),
    Boolean(user?.city),
    emailStatus === 'Verified',
    mobileStatus === 'Verified',
    identityStatus === VERIFICATION_STATUSES.VERIFIED,
    faceStatus === VERIFICATION_STATUSES.VERIFIED,
  ];
  const completionPercent = Math.round(
    (completionChecks.filter(Boolean).length / completionChecks.length) * 100
  );

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handlePreferenceChange = (e) => {
    const { name, value, type, checked } = e.target;
    const nextValue = type === 'checkbox' ? checked : value;
    setPreferenceForm((prev) => ({ ...prev, [name]: nextValue }));
    setPreferenceFeedback({ type: '', text: '' });
    if (preferenceErrors[name] || (name.startsWith('budget') && preferenceErrors.budgetRange)) {
      setPreferenceErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        if (name.startsWith('budget')) delete next.budgetRange;
        return next;
      });
    }
  };

  const handleSavePreferences = () => {
    const errs = validatePreferences(preferenceForm);
    setPreferenceErrors(errs);
    if (Object.keys(errs).length > 0) {
      setPreferenceFeedback({
        type: 'error',
        text: 'Please complete all required preference fields before saving.',
      });
      return;
    }
    const persisted = saveUserPreferences(user?.id, preferenceForm);
    setSavedPreferences(persisted);
    setIsEditingPreferences(false);
    setPreferenceFeedback({
      type: 'success',
      text: 'Preferences saved! Your roommate compatibility scores are now updated.',
    });
  };

  const handleEditPreferences = () => {
    if (!savedPreferences) return;
    setPreferenceForm({ ...savedPreferences });
    setIsEditingPreferences(true);
    setPreferenceErrors({});
    setPreferenceFeedback({ type: '', text: '' });
  };

  const handleUpdatePreferences = () => {
    const errs = validatePreferences(preferenceForm);
    setPreferenceErrors(errs);
    if (Object.keys(errs).length > 0) {
      setPreferenceFeedback({
        type: 'error',
        text: 'Please fix the highlighted preference fields before updating.',
      });
      return;
    }
    const persisted = saveUserPreferences(user?.id, preferenceForm);
    setSavedPreferences(persisted);
    setIsEditingPreferences(false);
    setPreferenceFeedback({
      type: 'success',
      text: 'Preferences updated successfully! Compatibility scores recalculated.',
    });
  };

  const handleResetPreferences = () => {
    const hasChanges =
      JSON.stringify(preferenceForm) !==
      JSON.stringify(savedPreferences || DEFAULT_USER_PREFERENCES);
    if (hasChanges && !window.confirm('Discard unsaved changes and reset preferences?')) {
      return;
    }
    setPreferenceForm(savedPreferences ? { ...savedPreferences } : DEFAULT_USER_PREFERENCES);
    setPreferenceErrors({});
    setPreferenceFeedback({
      type: 'success',
      text: savedPreferences
        ? 'Restored previously saved preferences.'
        : 'Preference form cleared.',
    });
  };

  const handleTabSelect = (tabId) => {
    setActiveTab(tabId);
    setSidebarOpen(false);
    if (tabId === 'matches-requests' || tabId === 'messages-calls' || tabId === 'dashboard-home') {
      setMatchRequests(getMatchRequests(user?.id, user?.name));
    }
    if (
      tabId === 'my-bookings' ||
      tabId === 'my-room' ||
      tabId === 'leave-requests' ||
      tabId === 'notifications' ||
      tabId === 'dashboard-home'
    ) {
      setUserBookings(getUserBookings(user?.id));
      setUserCheckIns(getUserCheckIns(user?.id));
      setLeaveRequests(getUserLeaveRequests(user?.id));
      setUnreadNotifCount(getUnreadCount(user?.id));
    }
    if (tabId !== 'my-bookings') {
      setActiveCheckInBooking(null);
    }
  };

  const handleMatchDecision = async (requestId, decision) => {
    setMatchNotice('');
    try {
      const updated = await respondToMatchRequest({
        requestId,
        decision,
        currentUserId: user?.id,
        currentUserName: user?.name,
      });
      setMatchRequests(updated);
      const changed = updated.find((r) => r.id === requestId);
      if (decision === 'reject') {
        setMatchNotice('Match request rejected. Next module remains locked for this request.');
      } else if (changed?.mutualMatchStatus === MUTUAL_MATCH_STATUS.CONFIRMED) {
        setMatchNotice('Mutual Match Confirmed! Chat & Video Call module is now unlocked.');
      } else {
        setMatchNotice('Acceptance recorded! Waiting for sender confirmation.');
      }
    } catch (err) {
      setMatchNotice(err.message || 'Unable to update match request.');
    }
  };

  const handleMatchCancel = async (requestId) => {
    setMatchNotice('');
    try {
      const updated = await cancelMatchRequest(requestId, user?.id, user?.name);
      setMatchRequests(updated);
      setMatchNotice('Pending request cancelled.');
    } catch (err) {
      setMatchNotice(err.message || 'Unable to cancel request.');
    }
  };

  const isChatModuleUnlocked = hasConfirmedMutualMatch(matchRequests);

  const fieldsLocked = Boolean(savedPreferences) && !isEditingPreferences;

  return (
    <div className="dashboard-shell">
      <aside className={`dashboard-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div>
          <div className="sidebar-role-badge">
            <User size={15} />
            <span>Member Portal</span>
          </div>
          <ul className="sidebar-nav-list">
            {MENU_ITEMS.map((item) => {
              const IconComponent = item.icon;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`sidebar-nav-btn ${activeTab === item.id ? 'active' : ''}`}
                    onClick={() => handleTabSelect(item.id)}
                  >
                    <IconComponent size={17} />
                    <span>
                      {item.label}
                      {item.id === 'notifications' && unreadNotifCount > 0
                        ? ` (${unreadNotifCount})`
                        : ''}
                    </span>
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
              aria-label="Toggle dashboard menu"
              onClick={() => setSidebarOpen((prev) => !prev)}
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div>
              <h1>Welcome, {user?.name || 'Member'}!</h1>
              <p>
                Welcome to your Cozykin Stays dashboard. Explore accommodation options, connect with
                compatible roommates, and manage your preferences.
              </p>
            </div>
          </div>

          <div className="dashboard-topbar-right">
            <div className="dashboard-user-pill">
              <div className="dashboard-user-avatar">
                <User size={17} />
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
            <div className="stat-icon-box">
              <HeartHandshake size={22} />
            </div>
            <div>
              <div className="stat-label">Total Roommate Matches</div>
              <div className="stat-value">3</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box amber">
              <Clock size={22} />
            </div>
            <div>
              <div className="stat-label">Pending Requests</div>
              <div className="stat-value">2</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box navy">
              <CheckCircle2 size={22} />
            </div>
            <div>
              <div className="stat-label">Profile Completion</div>
              <div className="stat-value">{completionPercent}%</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box">
              <Bell size={22} />
            </div>
            <div>
              <div className="stat-label">Unread Notifications</div>
              <div className="stat-value">{unreadNotifCount}</div>
            </div>
          </div>
        </div>

        <div className="dashboard-panel">
          {activeTab === 'dashboard-home' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Dashboard Home</h2>
                <Link to="/verification-status" className="btn btn-outline">
                  View Verification Status
                </Link>
              </div>

              <div className="completion-card">
                <div className="completion-header">
                  <span>Profile Completion</span>
                  <span>{completionPercent}%</span>
                </div>
                <div className="completion-bar-track">
                  <div className="completion-bar-fill" style={{ width: `${completionPercent}%` }} />
                </div>
              </div>

              <div className="verification-summary-grid">
                <div className="verification-mini-card">
                  <span className="mini-label">Email Verification</span>
                  <div>
                    <span className={`status-pill ${getStatusPillClass(emailStatus)}`}>
                      {emailStatus}
                    </span>
                  </div>
                </div>
                <div className="verification-mini-card">
                  <span className="mini-label">Mobile Verification</span>
                  <div>
                    <span className={`status-pill ${getStatusPillClass(mobileStatus)}`}>
                      {mobileStatus}
                    </span>
                  </div>
                </div>
                <div className="verification-mini-card">
                  <span className="mini-label">Identity Verification</span>
                  <div>
                    <span className={`status-pill ${getStatusPillClass(identityStatus)}`}>
                      {identityStatus}
                    </span>
                  </div>
                </div>
                <div className="verification-mini-card">
                  <span className="mini-label">Face Verification</span>
                  <div>
                    <span className={`status-pill ${getStatusPillClass(faceStatus)}`}>
                      {faceStatus}
                    </span>
                  </div>
                </div>
              </div>

              <div className="home-two-col-grid">
                <div className="info-tile">
                  <h3>Current Room Details (Demo)</h3>
                  <p style={{ marginBottom: 6 }}>
                    <strong>Cozykin Residency #104</strong> — Indiranagar, Bengaluru
                  </p>
                  <p>Shared 2BHK • Rent ₹12,000/mo • Move-in: 01 Jan 2027</p>
                </div>

                <div className="info-tile">
                  <h3>Recent Notifications (Demo)</h3>
                  <ul className="home-notif-list">
                    <li>Rohan Verma sent you a roommate connection request.</li>
                    <li>Cozykin Residency #104 booking status updated to Approved.</li>
                    <li>Complete Identity &amp; Face Verification to unlock all features.</li>
                  </ul>
                </div>
              </div>
            </>
          )}

          {activeTab === 'verification' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Identity &amp; Face Verification</h2>
                <Link to="/verification-status" className="btn btn-primary">
                  Open Verification Portal
                </Link>
              </div>
              <p>
                Current Identity Status: <strong>{identityStatus}</strong> • Face Status:{' '}
                <strong>{faceStatus}</strong>.
              </p>
            </>
          )}

          {activeTab === 'find-rooms' && (
            <>
              <div className="dashboard-panel-header">
                <h2>{selectedBookingRoomId ? 'Booking Management' : 'Find Rooms'}</h2>
                <Link to="/find-room" className="btn btn-outline">
                  Open Full Page View
                </Link>
              </div>
              {selectedBookingRoomId ? (
                <BookingManagement
                  roomId={selectedBookingRoomId}
                  onBackToRooms={() => setSelectedBookingRoomId(null)}
                  onBookingSubmitted={() => setUserBookings(getUserBookings(user?.id))}
                  onViewMyBookings={() => {
                    setSelectedBookingRoomId(null);
                    handleTabSelect('my-bookings');
                  }}
                />
              ) : (
                <FindRoomSection
                  embedded
                  onSelectRoom={(roomId) => setSelectedBookingRoomId(roomId)}
                />
              )}
            </>
          )}

          {activeTab === 'my-bookings' && (
            <>
              {activeCheckInBooking ? (
                <CheckInManagement
                  booking={activeCheckInBooking}
                  onBackToBookings={() => {
                    setActiveCheckInBooking(null);
                    setUserBookings(getUserBookings(user?.id));
                    setUserCheckIns(getUserCheckIns(user?.id));
                  }}
                  onCheckInCompleted={() => {
                    setUserBookings(getUserBookings(user?.id));
                    setUserCheckIns(getUserCheckIns(user?.id));
                  }}
                  onGoToMyRoom={() => {
                    setActiveCheckInBooking(null);
                    handleTabSelect('my-room');
                  }}
                />
              ) : (
                <>
                  <div className="dashboard-panel-header">
                    <h2>My Bookings</h2>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setSelectedBookingRoomId(null);
                        handleTabSelect('find-rooms');
                      }}
                    >
                      Browse More Rooms
                    </button>
                  </div>

                  {userBookings.length === 0 ? (
                    <div className="info-tile">
                      <p>
                        You have not booked any rooms yet. Visit <strong>Find Rooms</strong> to
                        select a room and submit a booking request.
                      </p>
                    </div>
                  ) : (
                    <div className="dashboard-table-wrap">
                      <table className="dashboard-table">
                        <thead>
                          <tr>
                            <th>Booking ID</th>
                            <th>Room</th>
                            <th>Location</th>
                            <th>Joining Date</th>
                            <th>Duration</th>
                            <th>Estimated Rent</th>
                            <th>Booking Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {userBookings.map((bkg) => {
                            const pillClass =
                              bkg.bookingStatus === BOOKING_STATUS.CONFIRMED ||
                              bkg.bookingStatus === BOOKING_STATUS.CHECKED_IN
                                ? 'verified'
                                : bkg.bookingStatus === BOOKING_STATUS.REJECTED ||
                                    bkg.bookingStatus === BOOKING_STATUS.AVAILABILITY_FAILED ||
                                    bkg.bookingStatus === BOOKING_STATUS.CANCELLED
                                  ? 'reported'
                                  : 'pending';
                            return (
                              <tr key={bkg.bookingId}>
                                <td>
                                  <code>{bkg.bookingId}</code>
                                </td>
                                <td>
                                  <strong>{bkg.roomCode}</strong> &bull; {bkg.roomTitle}
                                  {bkg.allocatedBed && (
                                    <div style={{ fontSize: '0.76rem', color: 'var(--teal-600)' }}>
                                      Allocated: {bkg.roomNumber} ({bkg.allocatedBed})
                                    </div>
                                  )}
                                </td>
                                <td>{bkg.location}</td>
                                <td>{bkg.joiningDate || bkg.moveInDate}</td>
                                <td>{bkg.stayDurationMonths || 1} mo</td>
                                <td>
                                  ₹
                                  {Number(
                                    bkg.rentDetails?.estimatedTotalRent || bkg.rent || 0
                                  ).toLocaleString('en-IN')}
                                </td>
                                <td>
                                  <span className={`status-pill ${pillClass}`}>
                                    {bkg.bookingStatus}
                                  </span>
                                  {bkg.adminNotes && (
                                    <div
                                      style={{
                                        fontSize: '0.75rem',
                                        color: 'var(--slate-500)',
                                        marginTop: 3,
                                      }}
                                    >
                                      {bkg.adminNotes}
                                    </div>
                                  )}
                                </td>
                                <td>
                                  {bkg.bookingStatus === BOOKING_STATUS.CONFIRMED ? (
                                    <button
                                      type="button"
                                      className="btn btn-primary"
                                      style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                                      onClick={() => setActiveCheckInBooking(bkg)}
                                    >
                                      Check-In
                                    </button>
                                  ) : bkg.bookingStatus === BOOKING_STATUS.PENDING_ADMIN ? (
                                    <button
                                      type="button"
                                      className="btn btn-outline"
                                      style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                                      onClick={() => {
                                        const updated = cancelUserBooking(bkg.bookingId, user?.id);
                                        setUserBookings(updated);
                                      }}
                                    >
                                      Cancel
                                    </button>
                                  ) : (
                                    <span
                                      style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}
                                    >
                                      —
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {activeTab === 'my-room' && (
            <>
              <div className="dashboard-panel-header">
                <h2>My Room</h2>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => handleTabSelect('my-bookings')}
                >
                  Go to My Bookings
                </button>
              </div>
              <MyRoomDashboard
                user={user}
                userBookings={userBookings}
                userCheckIns={userCheckIns}
                onGoToFindRooms={() => handleTabSelect('find-rooms')}
                onGoToMyBookings={() => handleTabSelect('my-bookings')}
                onStartCheckIn={(confirmedBkg) => {
                  setActiveCheckInBooking(confirmedBkg);
                  handleTabSelect('my-bookings');
                }}
                onRequestLeaveRoom={(ctx) => {
                  setLeaveContext(ctx);
                  setLeaveFeedback({ type: '', text: '' });
                  handleTabSelect('leave-requests');
                }}
                onRequestEmergencyLeave={() => {
                  handleTabSelect('emergency-leave');
                }}
                onRequestSmartReplacement={() => {
                  handleTabSelect('smart-replacement');
                }}
                onRequestCheckOut={() => {
                  handleTabSelect('checkout');
                }}
              />
            </>
          )}

          {activeTab === 'leave-requests' &&
            (() => {
              const activeCheckIn = userCheckIns.find((c) => c.checkInStatus === 'Checked In');
              const linkedBkg = activeCheckIn
                ? userBookings.find((b) => b.bookingId === activeCheckIn.bookingId)
                : null;
              const effectiveCtx =
                leaveContext ||
                (activeCheckIn
                  ? {
                      bookingId: activeCheckIn.bookingId,
                      roomId: activeCheckIn.roomId,
                      roomNumber: activeCheckIn.roomNumber,
                      allocatedBed: activeCheckIn.allocatedBed,
                      joiningDate: linkedBkg?.joiningDate || activeCheckIn.checkInDate,
                    }
                  : null);

              const todayStr = new Date().toLocaleDateString('en-CA');
              const calculatedNotice = calculateNoticePeriodDays(todayStr, leaveDate);
              const noticeSatisfied =
                calculatedNotice !== null && calculatedNotice >= REQUIRED_NOTICE_DAYS;

              const confirmedMutualMatches = matchRequests.filter(
                (m) => m.mutualMatchStatus === MUTUAL_MATCH_STATUS.CONFIRMED
              );

              const handleLeaveSubmit = async (e) => {
                e.preventDefault();
                setLeaveFeedback({ type: '', text: '' });
                try {
                  const updated = await submitLeaveRequest({
                    userId: user?.id,
                    userName: user?.name,
                    bookingId: effectiveCtx?.bookingId,
                    roomId: effectiveCtx?.roomId,
                    roomNumber: effectiveCtx?.roomNumber,
                    allocatedBed: effectiveCtx?.allocatedBed,
                    joiningDate: effectiveCtx?.joiningDate,
                    requestDate: todayStr,
                    expectedLeavingDate: leaveDate,
                    leavingReason: leaveReason,
                    additionalNotes: leaveNotes,
                  });
                  setLeaveRequests(updated);
                  setLeaveDate('');
                  setLeaveReason('');
                  setLeaveNotes('');
                  setLeaveFeedback({
                    type: 'success',
                    text: 'Leave request submitted! Status: Pending Admin Approval.',
                  });
                } catch (err) {
                  setLeaveFeedback({
                    type: 'error',
                    text: err.message || 'Unable to submit leave request.',
                  });
                }
              };

              return (
                <>
                  <div className="dashboard-panel-header">
                    <h2>Normal Leave Request &amp; Replacement Workflow</h2>
                  </div>

                  {leaveFeedback.text && (
                    <div
                      className={
                        leaveFeedback.type === 'success' ? 'contact-success' : 'pref-error-banner'
                      }
                      style={{ marginBottom: 16 }}
                      role="status"
                    >
                      {leaveFeedback.type === 'success' ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <AlertCircle size={18} />
                      )}
                      <span>{leaveFeedback.text}</span>
                    </div>
                  )}

                  {!effectiveCtx ? (
                    <div className="info-tile" style={{ marginBottom: 20 }}>
                      <p>
                        Only users with an active completed check-in (Module 15) can submit a normal
                        leave request.
                      </p>
                    </div>
                  ) : (
                    <form className="pref-section-block" onSubmit={handleLeaveSubmit}>
                      <h3 className="pref-section-title">
                        Leave Request — Room {effectiveCtx.roomNumber} (
                        {effectiveCtx.allocatedBed || 'Bed 1'}) &bull; Booking{' '}
                        <code>{effectiveCtx.bookingId}</code>
                      </h3>

                      <div className="pref-form-grid">
                        <div className="form-group">
                          <label htmlFor="leave-req-date">Request Date</label>
                          <input id="leave-req-date" type="date" value={todayStr} disabled />
                        </div>

                        <div className="form-group">
                          <label htmlFor="leave-date">Expected Leaving Date *</label>
                          <input
                            id="leave-date"
                            type="date"
                            min={todayStr}
                            required
                            value={leaveDate}
                            onChange={(e) => setLeaveDate(e.target.value)}
                          />
                        </div>

                        <div className="form-group">
                          <label htmlFor="leave-reason">Leaving Reason *</label>
                          <input
                            id="leave-reason"
                            type="text"
                            required
                            placeholder="e.g. Job relocation / Course completed"
                            value={leaveReason}
                            onChange={(e) => setLeaveReason(e.target.value)}
                          />
                        </div>

                        <div className="form-group">
                          <label htmlFor="leave-notes">Additional Notes</label>
                          <input
                            id="leave-notes"
                            type="text"
                            placeholder="Optional handover or departure notes"
                            value={leaveNotes}
                            onChange={(e) => setLeaveNotes(e.target.value)}
                          />
                        </div>
                      </div>

                      {calculatedNotice !== null && (
                        <div
                          className={`idv-age-banner ${
                            noticeSatisfied ? 'eligible' : 'ineligible'
                          }`}
                          style={{ marginBottom: 14 }}
                        >
                          {noticeSatisfied ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
                          <span>
                            Calculated Notice Period: <strong>{calculatedNotice} days</strong>{' '}
                            (Required policy: {REQUIRED_NOTICE_DAYS} days).{' '}
                            {noticeSatisfied
                              ? 'Notice period satisfied.'
                              : 'Warning: Notice period insufficient — admin review applies.'}
                          </span>
                        </div>
                      )}

                      <button type="submit" className="btn btn-primary">
                        Submit Request
                      </button>
                    </form>
                  )}

                  <h3 style={{ fontSize: '1.05rem', marginBottom: 12 }}>
                    Leave Request &amp; Replacement Status
                  </h3>
                  {leaveRequests.length === 0 ? (
                    <p style={{ fontSize: '0.9rem', color: 'var(--slate-500)' }}>
                      No leave requests submitted yet.
                    </p>
                  ) : (
                    <div className="match-requests-list">
                      {leaveRequests.map((req) => {
                        const pillClass =
                          req.status === LEAVE_STATUS.COMPLETED ||
                          req.status === LEAVE_STATUS.CHECKED_OUT ||
                          req.status === LEAVE_STATUS.APPROVED
                            ? 'verified'
                            : req.status === LEAVE_STATUS.REJECTED
                              ? 'reported'
                              : 'pending';

                        return (
                          <div key={req.requestId} className="info-tile">
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: 8,
                                marginBottom: 8,
                              }}
                            >
                              <strong>
                                {req.requestId} &bull; Room {req.roomNumber} ({req.allocatedBed})
                                &bull; Booking {req.bookingId}
                              </strong>
                              <span className={`status-pill ${pillClass}`}>{req.status}</span>
                            </div>

                            <p
                              style={{
                                fontSize: '0.85rem',
                                color: 'var(--slate-600)',
                                marginBottom: 6,
                              }}
                            >
                              <strong>Request Date:</strong> {req.requestDate} &bull;{' '}
                              <strong>Expected Leaving:</strong> {req.expectedLeavingDate} &bull;{' '}
                              <strong>Notice:</strong> {req.noticePeriodDays} days (
                              {req.noticePeriodSatisfied ? 'Policy Met' : 'Insufficient'})
                            </p>
                            <p
                              style={{
                                fontSize: '0.85rem',
                                color: 'var(--slate-600)',
                                marginBottom: 8,
                              }}
                            >
                              <strong>Reason:</strong> {req.leavingReason}
                              {req.rejectionReason && (
                                <span style={{ color: '#dc2626', marginLeft: 10 }}>
                                  • Rejection Reason: {req.rejectionReason}
                                </span>
                              )}
                            </p>

                            {/* Remaining Roommate Notification & YES/NO Choice */}
                            {req.status === LEAVE_STATUS.AWAITING_ROOMMATE && (
                              <div
                                style={{
                                  padding: 12,
                                  borderRadius: 8,
                                  backgroundColor: 'var(--white)',
                                  border: '1px solid var(--slate-200)',
                                  marginBottom: 8,
                                }}
                              >
                                <p style={{ fontSize: '0.85rem', marginBottom: 8 }}>
                                  <strong>Remaining Roommate Notification:</strong> Scheduled
                                  departure on {req.expectedLeavingDate}. Do remaining roommates
                                  require a replacement?
                                </p>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                  <button
                                    type="button"
                                    className="btn btn-primary"
                                    style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                                    onClick={async () => {
                                      await submitRoommateReplacementResponse(req.requestId, 'YES');
                                      setLeaveRequests(getUserLeaveRequests(user?.id));
                                    }}
                                  >
                                    YES – Need Replacement
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-outline"
                                    style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                                    onClick={async () => {
                                      await submitRoommateReplacementResponse(req.requestId, 'NO');
                                      setLeaveRequests(getUserLeaveRequests(user?.id));
                                    }}
                                  >
                                    NO – Do Not Need Replacement
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Replacement Matching Integration (Module 10/11/12) */}
                            {req.status === LEAVE_STATUS.REPLACEMENT_SEARCHING && (
                              <div
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: 8,
                                  marginBottom: 8,
                                }}
                              >
                                <button
                                  type="button"
                                  className="btn btn-navy"
                                  style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                                  onClick={() => handleTabSelect('find-roommates')}
                                >
                                  Find Replacement Roommate (Module 10)
                                </button>
                                {confirmedMutualMatches.length > 0 && (
                                  <button
                                    type="button"
                                    className="btn btn-primary"
                                    style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                                    onClick={async () => {
                                      const m = confirmedMutualMatches[0];
                                      const candId =
                                        m.direction === 'Sent' ? m.receiverId : m.senderId;
                                      const candName =
                                        m.direction === 'Sent' ? m.receiverName : m.senderName;
                                      await confirmReplacementCandidate(
                                        req.requestId,
                                        candId,
                                        candName
                                      );
                                      setLeaveRequests(getUserLeaveRequests(user?.id));
                                    }}
                                  >
                                    Confirm Mutual Match as Replacement
                                  </button>
                                )}
                              </div>
                            )}

                            {req.replacementCandidateName && (
                              <p
                                style={{
                                  fontSize: '0.84rem',
                                  color: 'var(--teal-600)',
                                  marginBottom: 8,
                                }}
                              >
                                Confirmed Replacement Candidate:{' '}
                                <strong>{req.replacementCandidateName}</strong>
                              </p>
                            )}

                            {/* Scheduled Check-out Action */}
                            {req.adminDecision === 'Approved' &&
                              !req.checkOutDate &&
                              req.status !== LEAVE_STATUS.AWAITING_ROOMMATE && (
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                                  onClick={async () => {
                                    await completeScheduledCheckOut(req.requestId);
                                    setLeaveRequests(getUserLeaveRequests(user?.id));
                                    setUserCheckIns(getUserCheckIns(user?.id));
                                    setUserBookings(getUserBookings(user?.id));
                                    setLeaveFeedback({
                                      type: 'success',
                                      text: 'Scheduled check-out completed! Bed allocation released.',
                                    });
                                  }}
                                >
                                  Complete Scheduled Check-out
                                </button>
                              )}

                            {req.checkOutDate && (
                              <p style={{ fontSize: '0.82rem', color: '#15803d', fontWeight: 600 }}>
                                Checked out on {req.checkOutDate} at {req.checkOutTime}.
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}

          {activeTab === 'find-roommates' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Find Roommates</h2>
                <Link to="/find-roommate" className="btn btn-outline">
                  Open Full Page View
                </Link>
              </div>
              <FindRoommateSection embedded />
            </>
          )}

          {activeTab === 'my-preferences' && (
            <>
              <div className="dashboard-panel-header">
                <div>
                  <h2>My Preferences</h2>
                  <p className="pref-subtitle">
                    Set your accommodation and roommate preferences to find compatible matches.
                  </p>
                </div>
                {savedPreferences && (
                  <span className="status-pill verified">
                    {isEditingPreferences ? 'Editing Mode' : 'Saved'}
                  </span>
                )}
              </div>

              {preferenceFeedback.text && (
                <div
                  className={
                    preferenceFeedback.type === 'success' ? 'contact-success' : 'pref-error-banner'
                  }
                  role="status"
                >
                  {preferenceFeedback.type === 'success' ? (
                    <CheckCircle2 size={18} />
                  ) : (
                    <AlertCircle size={18} />
                  )}
                  <span>{preferenceFeedback.text}</span>
                </div>
              )}

              {/* 1. Accommodation Preferences */}
              <div className="pref-section-block">
                <h3 className="pref-section-title">1. Accommodation Preferences</h3>
                <div className="pref-form-grid">
                  <div className="form-group">
                    <label>Monthly Budget (₹ / month) *</label>
                    <div className="pref-budget-row">
                      <input
                        type="number"
                        name="budgetMin"
                        min="1000"
                        placeholder="Min ₹ (e.g. 8000)"
                        value={preferenceForm.budgetMin}
                        disabled={fieldsLocked}
                        onChange={handlePreferenceChange}
                      />
                      <span className="pref-budget-sep">to</span>
                      <input
                        type="number"
                        name="budgetMax"
                        min="1000"
                        placeholder="Max ₹ (e.g. 15000)"
                        value={preferenceForm.budgetMax}
                        disabled={fieldsLocked}
                        onChange={handlePreferenceChange}
                      />
                    </div>
                    {preferenceErrors.budgetRange && (
                      <p className="pref-field-error">{preferenceErrors.budgetRange}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-location">Preferred Location *</label>
                    <input
                      id="pref-location"
                      type="text"
                      name="preferredLocation"
                      placeholder="e.g. Indiranagar, Bengaluru"
                      value={preferenceForm.preferredLocation}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    />
                    {preferenceErrors.preferredLocation && (
                      <p className="pref-field-error">{preferenceErrors.preferredLocation}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-sharing">Room Sharing Preference *</label>
                    <select
                      id="pref-sharing"
                      name="roomSharingPreference"
                      value={preferenceForm.roomSharingPreference}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select room sharing</option>
                      <option value="Private Room">Private Room</option>
                      <option value="2-Sharing">2-Sharing</option>
                      <option value="3-Sharing">3-Sharing</option>
                      <option value="Flexible">Flexible</option>
                    </select>
                    {preferenceErrors.roomSharingPreference && (
                      <p className="pref-field-error">{preferenceErrors.roomSharingPreference}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-bathroom">Bathroom Preference *</label>
                    <select
                      id="pref-bathroom"
                      name="bathroomPreference"
                      value={preferenceForm.bathroomPreference}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select bathroom preference</option>
                      <option value="Attached">Attached</option>
                      <option value="Shared">Shared</option>
                      <option value="No Preference">No Preference</option>
                    </select>
                    {preferenceErrors.bathroomPreference && (
                      <p className="pref-field-error">{preferenceErrors.bathroomPreference}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-ac">AC Preference *</label>
                    <select
                      id="pref-ac"
                      name="acPreference"
                      value={preferenceForm.acPreference}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select AC preference</option>
                      <option value="AC Required">AC Required</option>
                      <option value="Non-AC">Non-AC</option>
                      <option value="No Preference">No Preference</option>
                    </select>
                    {preferenceErrors.acPreference && (
                      <p className="pref-field-error">{preferenceErrors.acPreference}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* 2. Daily Lifestyle Preferences */}
              <div className="pref-section-block">
                <h3 className="pref-section-title">2. Daily Lifestyle Preferences</h3>
                <div className="pref-form-grid">
                  <div className="form-group">
                    <label htmlFor="pref-sleep-time">Sleeping Time *</label>
                    <select
                      id="pref-sleep-time"
                      name="sleepingTime"
                      value={preferenceForm.sleepingTime}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select sleeping time</option>
                      <option value="Before 10 PM">Before 10 PM</option>
                      <option value="10 PM – 12 AM">10 PM – 12 AM</option>
                      <option value="After 12 AM">After 12 AM</option>
                      <option value="Flexible">Flexible</option>
                    </select>
                    {preferenceErrors.sleepingTime && (
                      <p className="pref-field-error">{preferenceErrors.sleepingTime}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-wake-time">Wake-up Time *</label>
                    <select
                      id="pref-wake-time"
                      name="wakeUpTime"
                      value={preferenceForm.wakeUpTime}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select wake-up time</option>
                      <option value="Before 6 AM">Before 6 AM</option>
                      <option value="6 AM – 8 AM">6 AM – 8 AM</option>
                      <option value="After 8 AM">After 8 AM</option>
                      <option value="Flexible">Flexible</option>
                    </select>
                    {preferenceErrors.wakeUpTime && (
                      <p className="pref-field-error">{preferenceErrors.wakeUpTime}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-food">Food Habits *</label>
                    <select
                      id="pref-food"
                      name="foodHabits"
                      value={preferenceForm.foodHabits}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select food habits</option>
                      <option value="Vegetarian">Vegetarian</option>
                      <option value="Non-Vegetarian">Non-Vegetarian</option>
                      <option value="Vegan">Vegan</option>
                      <option value="Eggetarian">Eggetarian</option>
                    </select>
                    {preferenceErrors.foodHabits && (
                      <p className="pref-field-error">{preferenceErrors.foodHabits}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-smoking">Smoking Preference *</label>
                    <select
                      id="pref-smoking"
                      name="smokingPreference"
                      value={preferenceForm.smokingPreference}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select smoking preference</option>
                      <option value="Smoker">Smoker</option>
                      <option value="Non-Smoker">Non-Smoker</option>
                      <option value="No Preference">No Preference</option>
                    </select>
                    {preferenceErrors.smokingPreference && (
                      <p className="pref-field-error">{preferenceErrors.smokingPreference}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-drinking">Drinking Preference *</label>
                    <select
                      id="pref-drinking"
                      name="drinkingPreference"
                      value={preferenceForm.drinkingPreference}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select drinking preference</option>
                      <option value="Drinker">Drinker</option>
                      <option value="Non-Drinker">Non-Drinker</option>
                      <option value="Occasionally">Occasionally</option>
                      <option value="No Preference">No Preference</option>
                    </select>
                    {preferenceErrors.drinkingPreference && (
                      <p className="pref-field-error">{preferenceErrors.drinkingPreference}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-cleanliness">Cleanliness *</label>
                    <select
                      id="pref-cleanliness"
                      name="cleanliness"
                      value={preferenceForm.cleanliness}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select cleanliness</option>
                      <option value="Very Clean">Very Clean</option>
                      <option value="Moderate">Moderate</option>
                      <option value="Flexible">Flexible</option>
                    </select>
                    {preferenceErrors.cleanliness && (
                      <p className="pref-field-error">{preferenceErrors.cleanliness}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-noise">Noise Preference *</label>
                    <select
                      id="pref-noise"
                      name="noisePreference"
                      value={preferenceForm.noisePreference}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select noise preference</option>
                      <option value="Quiet Environment">Quiet Environment</option>
                      <option value="Moderate Noise">Moderate Noise</option>
                      <option value="No Preference">No Preference</option>
                    </select>
                    {preferenceErrors.noisePreference && (
                      <p className="pref-field-error">{preferenceErrors.noisePreference}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Personal & Social Preferences */}
              <div className="pref-section-block">
                <h3 className="pref-section-title">3. Personal and Social Preferences</h3>
                <div className="pref-form-grid">
                  <div className="form-group">
                    <label htmlFor="pref-visitors">Visitors *</label>
                    <select
                      id="pref-visitors"
                      name="visitors"
                      value={preferenceForm.visitors}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select visitors preference</option>
                      <option value="Allowed">Allowed</option>
                      <option value="Not Allowed">Not Allowed</option>
                      <option value="Occasionally">Occasionally</option>
                      <option value="No Preference">No Preference</option>
                    </select>
                    {preferenceErrors.visitors && (
                      <p className="pref-field-error">{preferenceErrors.visitors}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-pets">Pets *</label>
                    <select
                      id="pref-pets"
                      name="pets"
                      value={preferenceForm.pets}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select pets preference</option>
                      <option value="Pets Allowed">Pets Allowed</option>
                      <option value="Pets Not Allowed">Pets Not Allowed</option>
                      <option value="No Preference">No Preference</option>
                    </select>
                    {preferenceErrors.pets && (
                      <p className="pref-field-error">{preferenceErrors.pets}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="pref-work-schedule">Work Schedule *</label>
                    <select
                      id="pref-work-schedule"
                      name="workSchedule"
                      value={preferenceForm.workSchedule}
                      disabled={fieldsLocked}
                      onChange={handlePreferenceChange}
                    >
                      <option value="">Select work schedule</option>
                      <option value="Day Shift">Day Shift</option>
                      <option value="Night Shift">Night Shift</option>
                      <option value="Flexible">Flexible</option>
                      <option value="Student Schedule">Student Schedule</option>
                    </select>
                    {preferenceErrors.workSchedule && (
                      <p className="pref-field-error">{preferenceErrors.workSchedule}</p>
                    )}
                  </div>

                  <div className="form-group">
                    <label>Daily Routine</label>
                    <div className="pref-radio-group">
                      {['Morning Person', 'Night Person', 'Flexible'].map((opt) => (
                        <label key={opt} className="pref-radio-pill">
                          <input
                            type="radio"
                            name="dailyRoutine"
                            value={opt}
                            checked={preferenceForm.dailyRoutine === opt}
                            disabled={fieldsLocked}
                            onChange={handlePreferenceChange}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Social Habits</label>
                    <div className="pref-radio-group">
                      {['Introvert', 'Extrovert', 'Balanced'].map((opt) => (
                        <label key={opt} className="pref-radio-pill">
                          <input
                            type="radio"
                            name="socialHabits"
                            value={opt}
                            checked={preferenceForm.socialHabits === opt}
                            disabled={fieldsLocked}
                            onChange={handlePreferenceChange}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="form-group" style={{ marginTop: 12 }}>
                  <label htmlFor="pref-additional">Additional Lifestyle Requirements</label>
                  <textarea
                    id="pref-additional"
                    name="additionalLifestyleRequirements"
                    rows={3}
                    placeholder="Describe any specific roommate requirements (e.g., visitor policy, study hours, shared chores)..."
                    value={preferenceForm.additionalLifestyleRequirements}
                    disabled={fieldsLocked}
                    onChange={handlePreferenceChange}
                  />
                </div>

                <div className="pref-mandatory-box">
                  <span className="pref-mandatory-title">
                    Mandatory / Non-Negotiable Conditions (Rejects conflicting matches)
                  </span>
                  <div className="pref-mandatory-checks">
                    <label className="pref-check-label">
                      <input
                        type="checkbox"
                        name="mandatoryNoSmoking"
                        checked={Boolean(preferenceForm.mandatoryNoSmoking)}
                        disabled={fieldsLocked}
                        onChange={handlePreferenceChange}
                      />
                      <span>Smoking is not acceptable (Mandatory)</span>
                    </label>
                    <label className="pref-check-label">
                      <input
                        type="checkbox"
                        name="mandatoryBudget"
                        checked={Boolean(preferenceForm.mandatoryBudget)}
                        disabled={fieldsLocked}
                        onChange={handlePreferenceChange}
                      />
                      <span>Strict Budget Limit (Mandatory)</span>
                    </label>
                    <label className="pref-check-label">
                      <input
                        type="checkbox"
                        name="mandatoryFood"
                        checked={Boolean(preferenceForm.mandatoryFood)}
                        disabled={fieldsLocked}
                        onChange={handlePreferenceChange}
                      />
                      <span>Strict Food Habit (Mandatory)</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Four Action Buttons */}
              <div className="pref-actions-bar">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={Boolean(savedPreferences)}
                  onClick={handleSavePreferences}
                >
                  <Save size={16} />
                  <span>Save Preferences</span>
                </button>

                <button
                  type="button"
                  className="btn btn-navy"
                  disabled={!savedPreferences || isEditingPreferences}
                  onClick={handleEditPreferences}
                >
                  <Edit3 size={16} />
                  <span>Edit Preferences</span>
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!savedPreferences || !isEditingPreferences}
                  onClick={handleUpdatePreferences}
                >
                  <RefreshCw size={16} />
                  <span>Update Preferences</span>
                </button>

                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={savedPreferences !== null && !isEditingPreferences}
                  onClick={handleResetPreferences}
                >
                  <RotateCcw size={16} />
                  <span>Reset</span>
                </button>
              </div>
            </>
          )}

          {activeTab === 'matches-requests' &&
            (() => {
              const pendingList = matchRequests.filter(
                (r) => r.overallRequestStatus === MATCH_STATUS.PENDING
              );
              const acceptedList = matchRequests.filter(
                (r) => r.mutualMatchStatus === MUTUAL_MATCH_STATUS.CONFIRMED
              );
              const rejectedList = matchRequests.filter(
                (r) => r.overallRequestStatus === MATCH_STATUS.REJECTED
              );

              const visibleRequests =
                matchFilter === 'pending'
                  ? pendingList
                  : matchFilter === 'accepted'
                    ? acceptedList
                    : matchFilter === 'rejected'
                      ? rejectedList
                      : matchRequests;

              return (
                <>
                  <div className="dashboard-panel-header">
                    <div>
                      <h2>My Matches &amp; Requests</h2>
                      <p className="pref-subtitle">
                        Two-way mutual acceptance is required before Chat &amp; Video Call unlocks.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => handleTabSelect('find-roommates')}
                    >
                      Find More Roommates
                    </button>
                  </div>

                  {matchNotice && (
                    <div className="contact-success" role="status" style={{ marginBottom: 16 }}>
                      <CheckCircle2 size={18} />
                      <span>{matchNotice}</span>
                    </div>
                  )}

                  <div className="match-filter-tabs">
                    <button
                      type="button"
                      className={`match-tab-btn ${matchFilter === 'all' ? 'active' : ''}`}
                      onClick={() => setMatchFilter('all')}
                    >
                      All ({matchRequests.length})
                    </button>
                    <button
                      type="button"
                      className={`match-tab-btn ${matchFilter === 'pending' ? 'active' : ''}`}
                      onClick={() => setMatchFilter('pending')}
                    >
                      Pending Requests ({pendingList.length})
                    </button>
                    <button
                      type="button"
                      className={`match-tab-btn ${matchFilter === 'accepted' ? 'active' : ''}`}
                      onClick={() => setMatchFilter('accepted')}
                    >
                      Accepted / Mutual Matches ({acceptedList.length})
                    </button>
                    <button
                      type="button"
                      className={`match-tab-btn ${matchFilter === 'rejected' ? 'active' : ''}`}
                      onClick={() => setMatchFilter('rejected')}
                    >
                      Rejected Requests ({rejectedList.length})
                    </button>
                  </div>

                  {visibleRequests.length === 0 ? (
                    <div className="info-tile">
                      <p>No match requests in this category yet.</p>
                    </div>
                  ) : (
                    <div className="match-requests-list">
                      {visibleRequests.map((req) => {
                        const isSent = req.direction === 'Sent';
                        const otherName = isSent ? req.receiverName : req.senderName;
                        const otherAge = isSent ? req.receiverAge : req.senderAge;
                        const otherCategory = isSent ? req.receiverCategory : req.senderCategory;
                        const otherLocation = isSent ? req.receiverLocation : req.senderLocation;
                        const otherImage = isSent ? req.receiverImage : req.senderImage;

                        const isConfirmed = req.mutualMatchStatus === MUTUAL_MATCH_STATUS.CONFIRMED;
                        const isRejected = req.overallRequestStatus === MATCH_STATUS.REJECTED;

                        return (
                          <div key={req.id} className="match-request-card">
                            <div className="match-req-left">
                              {otherImage && (
                                <img
                                  src={otherImage}
                                  alt={otherName}
                                  className="match-req-avatar"
                                />
                              )}
                              <div>
                                <div className="match-req-title-row">
                                  <h3>
                                    {otherName} {otherAge ? `(${otherAge} yrs)` : ''}
                                  </h3>
                                  <span className="status-pill verified">
                                    <Sparkles size={12} style={{ marginRight: 4 }} />
                                    {req.compatibilityPercentage}% Match
                                  </span>
                                  <span
                                    className={`status-pill ${
                                      isConfirmed ? 'verified' : isRejected ? 'reported' : 'pending'
                                    }`}
                                  >
                                    {req.mutualMatchStatus}
                                  </span>
                                </div>
                                <p className="match-req-meta">
                                  {otherCategory} &bull; {otherLocation}
                                </p>
                                <p className="match-req-meta">
                                  <strong>Direction:</strong> {req.direction} &bull;{' '}
                                  <strong>Date:</strong>{' '}
                                  {new Date(req.createdAt).toLocaleDateString()} &bull;{' '}
                                  <strong>Sender:</strong> {req.senderAcceptanceStatus} &bull;{' '}
                                  <strong>Receiver:</strong> {req.receiverAcceptanceStatus}
                                </p>
                              </div>
                            </div>

                            <div className="match-req-actions">
                              {/* Received & awaiting receiver decision */}
                              {!isSent &&
                                req.overallRequestStatus === MATCH_STATUS.PENDING &&
                                req.receiverAcceptanceStatus === MATCH_STATUS.PENDING && (
                                  <>
                                    <button
                                      type="button"
                                      className="btn btn-primary"
                                      onClick={() => handleMatchDecision(req.id, 'accept')}
                                    >
                                      Accept
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-outline"
                                      onClick={() => handleMatchDecision(req.id, 'reject')}
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}

                              {/* Sent & receiver accepted, awaiting sender confirmation */}
                              {isSent &&
                                req.overallRequestStatus === MATCH_STATUS.PENDING &&
                                req.receiverAcceptanceStatus === MATCH_STATUS.ACCEPTED &&
                                req.senderAcceptanceStatus === MATCH_STATUS.PENDING && (
                                  <>
                                    <button
                                      type="button"
                                      className="btn btn-primary"
                                      onClick={() => handleMatchDecision(req.id, 'accept')}
                                    >
                                      Confirm Mutual Match
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-outline"
                                      onClick={() => handleMatchDecision(req.id, 'reject')}
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}

                              {/* Sent & still awaiting receiver */}
                              {isSent &&
                                req.overallRequestStatus === MATCH_STATUS.PENDING &&
                                req.receiverAcceptanceStatus === MATCH_STATUS.PENDING && (
                                  <button
                                    type="button"
                                    className="btn btn-outline"
                                    onClick={() => handleMatchCancel(req.id)}
                                  >
                                    Cancel Request
                                  </button>
                                )}

                              {/* Mutual Match Confirmed -> Unlock Next Module */}
                              {isConfirmed && (
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  onClick={() => handleTabSelect('messages-calls')}
                                >
                                  Proceed to Next Module
                                </button>
                              )}

                              {/* Rejected or Pending -> Next Module Locked */}
                              {!isConfirmed && (
                                <span className="match-locked-note">
                                  <Lock size={13} />
                                  {isRejected ? 'Rejected • Locked' : 'Next Module Locked'}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}

          {activeTab === 'messages-calls' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Messages &amp; Video Calls</h2>
              </div>

              {!isChatModuleUnlocked ? (
                <div className="locked-module-box">
                  <Lock size={34} />
                  <h3>Module Locked — Mutual Match Required</h3>
                  <p>
                    Chat and video calls remain locked until both you and a roommate confirm a
                    mutual match. Pending or rejected requests do not unlock this module.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleTabSelect('matches-requests')}
                  >
                    Go to My Matches &amp; Requests
                  </button>
                </div>
              ) : (
                <ChatSystem matchRequests={matchRequests} currentUser={user} />
              )}
            </>
          )}

          {activeTab === 'emergency-leave' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Emergency Leave Request</h2>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => handleTabSelect('my-room')}
                >
                  Back to My Room
                </button>
              </div>
              <EmergencyLeaveUser
                user={user}
                activeCheckIn={userCheckIns.find((c) => c.checkInStatus === 'Checked In') || null}
                matchRequests={matchRequests}
                onOpenFindRoommates={() => handleTabSelect('find-roommates')}
                onCheckOutCompleted={() => {
                  setUserCheckIns(getUserCheckIns(user?.id));
                  setUserBookings(getUserBookings(user?.id));
                }}
              />
            </>
          )}

          {activeTab === 'smart-replacement' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Smart Replacement Matching</h2>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => handleTabSelect('my-room')}
                >
                  Back to My Room
                </button>
              </div>
              <SmartReplacementFlow
                user={user}
                activeCheckIn={userCheckIns.find((c) => c.checkInStatus === 'Checked In') || null}
              />
            </>
          )}

          {activeTab === 'checkout' &&
            (() => {
              const activeCheckIn =
                userCheckIns.find((c) => c.checkInStatus === 'Checked In') || null;
              const linkedBooking = activeCheckIn
                ? userBookings.find((b) => b.bookingId === activeCheckIn.bookingId) || null
                : null;
              return (
                <>
                  <div className="dashboard-panel-header">
                    <h2>Check-out Management &amp; Stay History</h2>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => handleTabSelect('my-room')}
                    >
                      Back to My Room
                    </button>
                  </div>
                  <CheckOutUser
                    user={user}
                    activeCheckIn={activeCheckIn}
                    linkedBooking={linkedBooking}
                    onCheckOutSubmitted={() => {
                      setUserBookings(getUserBookings(user?.id));
                      setUserCheckIns(getUserCheckIns(user?.id));
                    }}
                  />
                </>
              );
            })()}

          {activeTab === 'reviews' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Review &amp; Feedback</h2>
              </div>
              <ReviewFeedbackUser user={user} />
            </>
          )}

          {activeTab === 'notifications' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Notification Center</h2>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => handleTabSelect('settings')}
                >
                  Notification Preferences
                </button>
              </div>
              <NotificationCenter
                userId={user?.id}
                onNavigateTab={(tab) => handleTabSelect(tab)}
                onUnreadChange={(cnt) => setUnreadNotifCount(cnt)}
              />
            </>
          )}

          {activeTab === 'settings' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Account &amp; Notification Settings</h2>
              </div>
              <NotificationPreferencesPanel userId={user?.id} />
              <UserSecurityPrivacyCenter user={user} />
            </>
          )}

          {activeTab !== 'dashboard-home' &&
            activeTab !== 'verification' &&
            activeTab !== 'find-rooms' &&
            activeTab !== 'find-roommates' &&
            activeTab !== 'my-preferences' &&
            activeTab !== 'matches-requests' &&
            activeTab !== 'messages-calls' &&
            activeTab !== 'my-bookings' &&
            activeTab !== 'my-room' &&
            activeTab !== 'leave-requests' &&
            activeTab !== 'emergency-leave' &&
            activeTab !== 'smart-replacement' &&
            activeTab !== 'checkout' &&
            activeTab !== 'reviews' &&
            activeTab !== 'notifications' &&
            activeTab !== 'settings' && (
              <>
                <div className="dashboard-panel-header">
                  <h2>{MENU_ITEMS.find((m) => m.id === activeTab)?.label}</h2>
                </div>
                <p>
                  This section is ready in the sidebar navigation and will be built in the upcoming
                  implementation phases.
                </p>
              </>
            )}
        </div>
      </div>
    </div>
  );
}

export default UserDashboard;
