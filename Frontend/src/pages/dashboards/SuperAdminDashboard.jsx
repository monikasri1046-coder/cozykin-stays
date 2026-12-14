import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Crown,
  Users,
  Shield,
  Building2,
  CheckCircle2,
  Clock,
  UserPlus,
  UserCog,
  Key,
  Settings,
  Activity,
  Lock,
  BarChart3,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './Dashboard.css';

const SUPER_ADMIN_MENU = [
  { id: 'overview', label: 'Platform Overview', icon: Crown },
  { id: 'create-admin', label: 'Create Admin Accounts', icon: UserPlus },
  { id: 'manage-admins', label: 'Manage Admin Accounts', icon: Shield },
  { id: 'manage-users', label: 'Manage User Accounts', icon: Users },
  { id: 'assign-roles', label: 'Assign & Manage Roles', icon: UserCog },
  { id: 'permissions', label: 'Manage Permissions', icon: Lock },
  { id: 'system-settings', label: 'System Settings', icon: Settings },
  { id: 'activity-logs', label: 'Platform Activity Logs', icon: Activity },
  { id: 'analytics', label: 'View Reports & Analytics', icon: BarChart3 },
];

function SuperAdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="dashboard-shell">
      <aside className={`dashboard-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div>
          <div className="sidebar-role-badge">
            <Crown size={15} />
            <span>Super Admin</span>
          </div>
          <ul className="sidebar-nav-list">
            {SUPER_ADMIN_MENU.map((item) => {
              const IconComponent = item.icon;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`sidebar-nav-btn ${activeTab === item.id ? 'active' : ''}`}
                    onClick={() => {
                      setActiveTab(item.id);
                      setSidebarOpen(false);
                    }}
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
              aria-label="Toggle super admin menu"
              onClick={() => setSidebarOpen((prev) => !prev)}
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div>
              <h1>Super Admin Control Center — {user?.name || 'Super Admin'}</h1>
              <p>
                Manage the complete Cozykin Stays platform, control administrator access, assign
                roles, and monitor overall system activities.
              </p>
            </div>
          </div>

          <div className="dashboard-topbar-right">
            <div className="dashboard-user-pill">
              <div className="dashboard-user-avatar">
                <Crown size={17} />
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
              <div className="stat-label">Total Users</div>
              <div className="stat-value">1,284</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box">
              <Shield size={22} />
            </div>
            <div>
              <div className="stat-label">Total Admins</div>
              <div className="stat-value">12</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box navy">
              <Building2 size={22} />
            </div>
            <div>
              <div className="stat-label">Total Accommodation Listings</div>
              <div className="stat-value">342</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box">
              <CheckCircle2 size={22} />
            </div>
            <div>
              <div className="stat-label">Total Verified Listings</div>
              <div className="stat-value">315</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon-box amber">
              <Clock size={22} />
            </div>
            <div>
              <div className="stat-label">Pending Approvals</div>
              <div className="stat-value">27</div>
            </div>
          </div>
        </div>

        <div className="dashboard-panel">
          {activeTab === 'overview' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Platform Governance &amp; Recent Activity</h2>
              </div>
              <div className="panel-grid">
                <div className="info-tile">
                  <h3>Administrator Access</h3>
                  <p>12 active regional admins managing Bengaluru, Pune, Mumbai, and Hyderabad.</p>
                </div>
                <div className="info-tile">
                  <h3>Role-Based Security</h3>
                  <p>Strict RBAC enforced across user, admin, and superadmin endpoints.</p>
                </div>
                <div className="info-tile">
                  <h3>System Health</h3>
                  <p>All authentication, verification, and search modules operational.</p>
                </div>
              </div>
            </>
          )}

          {activeTab === 'create-admin' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Create Admin Accounts</h2>
              </div>
              <p>Provision new administrator accounts with scoped regional or moderation access.</p>
            </>
          )}

          {activeTab === 'manage-admins' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Manage Admin Accounts</h2>
              </div>
              <p>View, suspend, or audit existing administrator accounts across the platform.</p>
            </>
          )}

          {activeTab === 'manage-users' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Manage User Accounts</h2>
              </div>
              <p>Full oversight of all 1,284 registered Cozykin Stays user accounts.</p>
            </>
          )}

          {activeTab === 'assign-roles' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Assign and Manage Roles</h2>
              </div>
              <p>
                <Key size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Promote or demote account roles (`user`, `admin`, `superadmin`) securely via backend
                authorization.
              </p>
            </>
          )}

          {activeTab === 'permissions' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Manage Permissions</h2>
              </div>
              <p>
                Configure fine-grained permissions for listing approvals, user bans, and payouts.
              </p>
            </>
          )}

          {activeTab === 'system-settings' && (
            <>
              <div className="dashboard-panel-header">
                <h2>System Settings</h2>
              </div>
              <p>Manage age-eligibility rules (18–40), session policies, and platform defaults.</p>
            </>
          )}

          {activeTab === 'activity-logs' && (
            <>
              <div className="dashboard-panel-header">
                <h2>Platform Activity Logs</h2>
              </div>
              <div className="dashboard-table-wrap">
                <table className="dashboard-table">
                  <thead>
                    <tr>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Role</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Priya Nair</td>
                      <td>Verified Listing #315</td>
                      <td>admin</td>
                      <td>Today, 20:45</td>
                    </tr>
                    <tr>
                      <td>Vikram Mehta</td>
                      <td>Updated RBAC Policy</td>
                      <td>superadmin</td>
                      <td>Today, 19:10</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab === 'analytics' && (
            <>
              <div className="dashboard-panel-header">
                <h2>View Reports and Analytics</h2>
              </div>
              <p>
                Monitor user growth, verified accommodation conversion, and roommate match rates.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default SuperAdminDashboard;
