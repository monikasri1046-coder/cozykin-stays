import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { API_BASE_URL } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { Action, Decision, Field, Records, day, money, useResource } from './shared';
import { Documents, Preferences, Privacy, Profile, Verification } from './Account';
import { Bookings, Payments, Refunds, Replacements, Stay } from './Stays';
import { Roommates, Messages, Matches } from './Connections';
import Rooms from './Rooms';

function Overview() {
  const { data, pending } = useResource('/admin/overview');
  return (
    pending || (
      <div className="live-grid">
        {Object.entries(data).map(([key, value]) => (
          <article key={key}>
            <small>{key.replace(/[A-Z]/g, (c) => ' ' + c).toUpperCase()}</small>
            <h2>{key === 'totalRevenue' ? money(value) : value}</h2>
          </article>
        ))}
      </div>
    )
  );
}

function Notifications() {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const socket = io(API_BASE_URL, { withCredentials: true });
    socket.on('notification:new', () => setRevision((n) => n + 1));
    return () => socket.disconnect();
  }, []);
  return (
    <Records
      key={revision}
      path="/notifications"
      select={(data) => data.notifications}
      header={(data, reload) => (
        <>
          <p>{data.unreadCount} unread</p>
          <Action
            path="/notifications/read-all"
            method="PATCH"
            label="Mark all read"
            done={reload}
          />
        </>
      )}
    >
      {(r, reload) => (
        <>
          <h3>{r.title}</h3>
          <p>
            {day(r.created_at)} · {r.message}
          </p>
          <div className="live-actions">
            {!r.is_read && (
              <Action
                path={'/notifications/' + r.id + '/read'}
                method="PATCH"
                label="Mark read"
                done={reload}
              />
            )}
            <Action
              path={'/notifications/' + r.id}
              method="DELETE"
              label="Dismiss"
              confirm="Dismiss this notification from your inbox?"
              done={reload}
            />
          </div>
        </>
      )}
    </Records>
  );
}

function Reviews({ admin }) {
  return (
    <Records path={admin ? '/admin/reviews' : '/reviews/my'}>
      {(r, reload) => (
        <>
          <h3>
            {r.room_name} · {r.overall_rating}/5
          </h3>
          {r.written_feedback}
          <p>
            {r.moderation_status} {r.report_reason}
          </p>
          {admin && (
            <Decision
              choices={['Approved', 'Removed']}
              field="status"
              path={'/reviews/admin/' + r.id + '/moderate'}
              done={reload}
            />
          )}
        </>
      )}
    </Records>
  );
}

function Complaints({ admin }) {
  return (
    <Records
      path={admin ? '/admin/complaints' : '/reviews/complaints/my'}
      header={(_, reload) =>
        !admin && (
          <Action label="Submit complaint" path="/reviews/complaints" done={reload} reset>
            <Field name="category" />
            <Field name="description" />
          </Action>
        )
      }
    >
      {(r, reload) => (
        <>
          <h3>
            {r.category} · {r.status}
          </h3>
          <p>{r.description}</p>
          <p>{r.resolution_notes}</p>
          {admin && (
            <Action
              method="PATCH"
              path={'/admin/complaints/' + r.id + '/resolve'}
              label="Update complaint"
              done={reload}
            >
              <Field name="status" options={['Investigating', 'Resolved', 'Dismissed']} />
              <Field name="notes" />
            </Action>
          )}
        </>
      )}
    </Records>
  );
}

function VerificationQueue() {
  const [open, setOpen] = useState(null);
  return (
    <Records
      path="/verification/admin/queue"
      header={(_, reload) => <button onClick={reload}>Refresh queue</button>}
    >
      {(r, reload) => (
        <>
          <h3>
            {r.full_name} ·{' '}
            {r.stage === 'Information requested' ? 'Waiting for resident' : r.status}
          </h3>
          <p>
            {r.review_method} review · {r.document_type || 'No upload requested'} {r.masked_ref}
          </p>
          <p>{r.review_notes}</p>
          <button onClick={() => setOpen(open === r.id ? null : r.id)}>
            {open === r.id ? 'Close' : 'Review case'}
          </button>
          {open === r.id && (
            <>
              {r.review_method === 'Assisted' ? (
                <p>
                  Arrange a private check with {r.email}
                  {r.mobile && ' or ' + r.mobile}. Confirm current evidence before approval.
                </p>
              ) : (
                <Documents userId={r.user_id} />
              )}
              {r.status === 'Under Review' && r.stage !== 'Information requested' && (
                <Action
                  path={'/verification/admin/' + r.user_id + '/review'}
                  method="PATCH"
                  body={{ revision: r.revision }}
                  label="Save review"
                  done={() => {
                    setOpen(null);
                    reload();
                  }}
                >
                  <Field
                    name="decision"
                    options={['Information requested', 'Verified', 'Rejected']}
                  />
                  <Field
                    name="notes"
                    label="Message visible to resident (omit ID numbers)"
                    maxLength={500}
                  />
                  <Field
                    name="checked"
                    type="checkbox"
                    required={false}
                    label="I checked current identity evidence (required to approve)"
                  />
                </Action>
              )}
            </>
          )}
        </>
      )}
    </Records>
  );
}

function Admins() {
  return (
    <Records
      path="/super-admin/admins"
      header={(_, reload) => (
        <Action
          path="/super-admin/admins"
          label="Create administrator"
          done={reload}
          reset
          body={(values) => ({
            ...values,
            permissions: values.permissions
              .split(',')
              .map((p) => p.trim())
              .filter(Boolean),
          })}
        >
          <Field name="fullName" />
          <Field type="email" name="email" />
          <Field name="mobile" />
          <Field name="password" type="password" minLength="12" />
          <Field
            name="permissions"
            label="Permissions (comma separated, phones for phone access, * for all)"
          />
        </Action>
      )}
    >
      {(r, reload) => (
        <>
          <h3>
            {r.full_name} · {r.account_status}
          </h3>
          <p>
            {r.email} · {r.admin_permissions_json}
          </p>
          {r.role === 'admin' && (
            <>
              <Decision
                path={'/super-admin/admins/' + r.id}
                field="accountStatus"
                choices={['Active', 'Suspended']}
                done={reload}
              />
              <Action
                path={'/super-admin/admins/' + r.id}
                method="PATCH"
                label="Save permissions"
                done={reload}
                body={(values) => ({
                  permissions: values.permissions
                    .split(',')
                    .map((p) => p.trim())
                    .filter(Boolean),
                })}
              >
                <Field name="permissions" label="Permissions (comma separated)" />
              </Action>
            </>
          )}
        </>
      )}
    </Records>
  );
}

function Checkouts() {
  return (
    <Records path="/admin/checkouts">
      {(r, reload) => (
        <>
          <h3>
            {r.full_name} · {r.room_name} · {r.status}
          </h3>
          <p>
            {day(r.requested_leaving_date)} · {r.reason}
          </p>
          {r.status === 'Pending' && (
            <Action
              path={'/stay/admin/check-out/' + r.id + '/complete'}
              method="PATCH"
              label="Review checkout"
              done={reload}
              confirm="Submit checkout decision?"
            >
              <Field name="decision" options={['Completed', 'Rejected']} />
              <Field name="actualLeavingDate" type="date" />
              {['pendingRent', 'damageCharges', 'otherCharges'].map((n) => (
                <Field key={n} name={n} value="0" type="number" min="0" />
              ))}
              <Field name="inspectionRemarks" />
            </Action>
          )}
        </>
      )}
    </Records>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const admin = user.role !== 'user';
  const canManageStatus =
    user.role === 'superadmin' ||
    !user.adminPermissions?.length ||
    user.adminPermissions.includes('*') ||
    user.adminPermissions.includes('security');
  const tabs = admin
    ? {
        Overview: <Overview />,
        Rooms: <Rooms manage />,
        Verification: <VerificationQueue />,
        Users: (
          <Records path="/admin/users">
            {(r, reload) => (
              <>
                <h3>
                  {r.full_name} · {r.account_status}
                </h3>
                {r.email}
                {r.mobile && ' · ' + r.mobile} · {r.verification_status}
                {canManageStatus && (
                  <Decision
                    path={'/admin/users/' + r.id + '/status'}
                    choices={['Active', 'Suspended', 'Blocked']}
                    field="status"
                    done={reload}
                  />
                )}
              </>
            )}
          </Records>
        ),
        Security: (
          <Records
            path="/admin/security"
            select={(data) => data.sessions}
            header={(data) => (
              <>
                <h3>Failed logins and restricted accounts</h3>
                {data.accounts.length === 0 && <p>No accounts flagged.</p>}
                {data.accounts.map((r) => (
                  <p key={r.id}>
                    {r.full_name} · {r.account_status} · {r.failed_login_attempts} failed attempts
                  </p>
                ))}
                <h3>Active resident devices</h3>
              </>
            )}
          >
            {(r, reload) => (
              <>
                {r.full_name} · {r.device_name} · {day(r.last_active_at)}
                <Action
                  path={'/admin/security/sessions/' + r.id}
                  method="DELETE"
                  label="Revoke session"
                  confirm="Sign this resident out?"
                  done={reload}
                />
              </>
            )}
          </Records>
        ),
        Inbox: (
          <Records path="/admin/contact">
            {(r, reload) => (
              <>
                <h3>
                  {r.subject} · {r.status}
                </h3>
                <p>
                  {r.full_name} · {r.email} · {r.phone}
                </p>
                <p>{r.message}</p>
                {r.status === 'Open' && (
                  <Action
                    path={'/admin/contact/' + r.id}
                    method="PATCH"
                    label="Resolve"
                    done={reload}
                  />
                )}
              </>
            )}
          </Records>
        ),
        Checkouts: <Checkouts />,
        Emergencies: (
          <Records path="/admin/emergency-requests">
            {(r, reload) => (
              <>
                <h3>
                  {r.full_name} · {r.status}
                </h3>
                {r.emergency_reason} · {day(r.expected_leaving_date)}
                {r.status === 'Pending Emergency Admin Review' && (
                  <Decision
                    path={'/admin/emergency-requests/' + r.id + '/review'}
                    choices={['Approved', 'Rejected']}
                    field="status"
                    done={reload}
                  />
                )}
              </>
            )}
          </Records>
        ),
        Appeals: (
          <Records path="/admin/appeals">
            {(r, reload) => (
              <>
                <h3>
                  {r.full_name} · {r.status}
                </h3>
                {r.reason} · {r.details}
                {r.status === 'Pending Review' && (
                  <Decision
                    path={'/admin/appeals/' + r.id + '/review'}
                    choices={['Approved', 'Rejected']}
                    done={reload}
                  />
                )}
              </>
            )}
          </Records>
        ),
        ...(user.role === 'superadmin'
          ? {
              Administrators: <Admins />,
              Refunds: <Refunds review />,
              'Payment events': (
                <Records path="/payments/admin/events">
                  {(e) => (
                    <>
                      <h3>{e.outcome}</h3>
                      <p>
                        {day(e.created_at)} · {e.event_kind} · {e.payment_id} · {e.provider_id}
                      </p>
                      {e.refund_id}
                    </>
                  )}
                </Records>
              ),
              Audit: (
                <Records path="/super-admin/audit-logs">
                  {(r) => (
                    <>
                      {day(r.created_at)} · {r.actor_role} · {r.action} · {r.target}
                    </>
                  )}
                </Records>
              ),
            }
          : {}),
      }
    : {
        'My stay': <Stay />,
        Rooms: <Rooms />,
        Profile: <Profile />,
        Verification: <Verification />,
        Preferences: <Preferences />,
        Roommates: <Roommates />,
        Matches: <Matches />,
        Messages: <Messages />,
        Payments: <Payments />,
        Privacy: <Privacy />,
      };
  tabs.Notices = (
    <Records path={admin ? '/admin/leave-requests' : '/leave-requests'}>
      {(r, reload) => (
        <>
          <h3>
            {r.full_name} · {day(r.leaving_date)} · {r.status}
          </h3>
          <p>{r.reason}</p>
          <p>{r.notes}</p>
          {admin && r.status === 'Pending' && (
            <Action
              path={'/admin/leave-requests/' + r.id}
              method="PATCH"
              label="Review notice"
              done={reload}
            >
              <Field name="status" options={['Approved', 'Rejected', 'More information']} />
              <Field name="notes" maxLength={500} />
            </Action>
          )}
          {!admin && r.status === 'More information' && (
            <Action
              path={'/leave-requests/' + r.id}
              method="PATCH"
              label="Send information"
              done={reload}
            >
              <Field name="reason" maxLength={500} value={r.reason} />
            </Action>
          )}
          {!admin && ['Pending', 'More information'].includes(r.status) && (
            <Action
              path={'/leave-requests/' + r.id}
              method="PATCH"
              label="Withdraw"
              body={{ status: 'Withdrawn' }}
              done={reload}
            />
          )}
        </>
      )}
    </Records>
  );
  Object.assign(tabs, {
    Bookings: <Bookings admin={admin} />,
    Replacements: <Replacements admin={admin} />,
    Reviews: <Reviews admin={admin} />,
    Complaints: <Complaints admin={admin} />,
    Notifications: <Notifications />,
  });
  if (
    user.role === 'admin' &&
    user.adminPermissions?.length &&
    !user.adminPermissions.includes('*')
  ) {
    const required = {
      Security: 'security',
      Rooms: 'rooms',
      Verification: 'verifications',
      Users: 'users',
      Checkouts: 'checkout',
      Emergencies: 'checkout',
      Notices: 'checkout',
      Appeals: 'security',
      Inbox: 'complaints',
      Bookings: 'bookings',
      Replacements: 'replacements',
      Reviews: 'reviews',
      Complaints: 'complaints',
    };
    for (const [name, permission] of Object.entries(required)) {
      if (!user.adminPermissions.includes(permission)) delete tabs[name];
    }
  }
  const tab = Object.hasOwn(tabs, params.get('tab')) ? params.get('tab') : Object.keys(tabs)[0];
  return (
    <div className="live live-dashboard container">
      <aside>
        <h3>{user.name}</h3>
        <p>{user.role}</p>
        <nav aria-label="Dashboard">
          {Object.keys(tabs).map((t) => (
            <button
              key={t}
              aria-current={t === tab ? 'page' : undefined}
              onClick={() => setParams({ tab: t })}
            >
              {t}
            </button>
          ))}
        </nav>
      </aside>
      <section key={tab}>
        <h2>{tab}</h2>
        {tabs[tab]}
      </section>
    </div>
  );
}
