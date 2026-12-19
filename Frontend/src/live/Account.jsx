import React, { useState } from 'react';
import { Action, Field, Records, api, day, useResource } from './shared';

export function Verification() {
  const { data, pending, reload } = useResource('/verification/status');
  const [older, setOlder] = useState(false);
  if (pending) return pending;
  const editable =
    ['Pending', 'Rejected'].includes(data.status) || data.stage === 'Information requested';
  return (
    <>
      <h3>
        Identity verification ·{' '}
        {data.stage === 'Information requested' ? 'More information needed' : data.status}
      </h3>
      <button onClick={reload}>Refresh status</button>
      {data.id && (
        <p>
          Reference {data.id} · {data.review_method} review
        </p>
      )}
      {data.review_notes && <p role="status">{data.review_notes}</p>}
      {!editable && data.status === 'Under Review' && (
        <p>
          Your account is saved.{' '}
          {data.review_method === 'Assisted'
            ? 'A reviewer can contact you using your registered details to arrange a private check.'
            : 'A reviewer will check your submission.'}{' '}
          You can continue browsing.
        </p>
      )}
      {data.status === 'Rejected' && <p>You can submit again or appeal from Privacy.</p>}
      {editable && (
        <>
          <p>
            Does your Aadhaar show a childhood photo? Choose a current photo ID or request help. Do
            not upload Aadhaar or enter its number.
          </p>
          <label>
            <input type="checkbox" checked={older} onChange={(e) => setOlder(e.target.checked)} />{' '}
            My ID photo is outdated
          </label>
          {older && <p>Changes in appearance are normal. You do not need to register again.</p>}
          <h4>Request a private review</h4>
          <Action path="/verification/assistance" label="Request assisted review" done={reload}>
            <Field
              type="checkbox"
              name="consent"
              label="I agree to be contacted for identity review. No document upload is needed now."
            />
          </Action>
          <h4>Or use a current photo ID</h4>
          <Action
            path="/verification/submit"
            multipart
            done={reload}
            label="Submit for manual review"
          >
            <input type="hidden" name="olderPhoto" value={String(older)} />
            <Field name="documentType" options={['Passport', 'Driving Licence', 'Voter ID']} />
            <Field name="documentReference" minLength="4" maxLength="100" />
            <Field type="file" name="idFront" accept="image/*,application/pdf" />
            <Field type="file" name="idBack" required={false} accept="image/*,application/pdf" />
            <Field type="file" name="liveSelfie" capture="user" accept="image/*" />
            <Field
              type="checkbox"
              name="consent"
              value="true"
              label="I consent to encrypted storage and manual review of these files for identity verification."
            />
          </Action>
        </>
      )}
    </>
  );
}

function ContactChange({ channel }) {
  const [target, setTarget] = useState('');
  return (
    <details>
      <summary>Change {channel}</summary>
      <Action
        label="Send verification code"
        run={async ({ contact }) => {
          setTarget('');
          const result = await api('/auth/send-' + channel + '-otp', {
            method: 'POST',
            body: { target: contact, purpose: channel + '_change' },
          });
          if (!result.delivered) throw Error(result.providerNotice || 'Delivery unavailable.');
          setTarget(contact);
        }}
      >
        <Field
          name="contact"
          label={'New ' + channel}
          type={channel === 'email' ? 'email' : 'tel'}
          pattern={channel === 'mobile' ? '[6-9][0-9]{9}' : undefined}
        />
      </Action>
      {target && (
        <Action
          path="/users/me/contact"
          method="PUT"
          body={{ [channel]: target }}
          label={'Confirm ' + target}
          done={() => window.location.reload()}
        >
          <Field name="otp" label="Verification code" pattern="[0-9]{6}" />
        </Action>
      )}
    </details>
  );
}

export function Profile() {
  const { data, pending, reload } = useResource('/users/me');
  if (pending) return pending;
  return (
    <>
      <h3>{data.full_name}</h3>
      <p>
        {data.email} · {data.mobile} · {data.verification_status}
      </p>
      <Action
        path="/users/me"
        method="PUT"
        label="Save profile"
        done={() => window.location.reload()}
      >
        {!data.gender || data.gender === 'Prefer not to say' ? (
          <Field
            name="gender"
            label="Gender for rooms and matching (locked once selected)"
            options={['Prefer not to say', 'Male', 'Female', 'Other']}
          />
        ) : (
          <p>Gender · {data.gender}</p>
        )}
        <Field name="fullName" value={data.full_name} />
        <Field
          name="userCategory"
          value={data.user_category}
          options={['Student', 'Employee', 'Fresh Graduate', 'Self-Employed', 'Other']}
        />
        {['occupationDetails', 'city', 'locality', 'preferredLocation'].map((key) => (
          <Field
            key={key}
            name={key}
            required={false}
            value={data[key.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())]}
          />
        ))}
      </Action>
      <Action path="/users/me/photo" label="Upload photo" multipart done={reload} reset>
        <Field name="photo" type="file" accept="image/*" />
      </Action>
      <ContactChange channel="email" />
      <ContactChange channel="mobile" />
      <Action path="/auth/change-password" label="Change password" reset>
        <Field name="currentPassword" type="password" />
        <Field name="newPassword" type="password" minLength="8" />
      </Action>
    </>
  );
}

export function Preferences() {
  const { data, pending, reload } = useResource('/preferences');
  if (pending) return pending;
  const defaults = {
    minBudget: 5000,
    maxBudget: 15000,
    preferredLocation: '',
    sleepingTime: '23:00',
    wakeUpTime: '07:00',
    foodHabits: 'No Preference',
    smokingPreference: 'Non-Smoker',
    drinkingPreference: 'No Preference',
    cleanliness: 'Moderate',
    noisePreference: 'Quiet Environment',
    visitorsPreference: 'Occasionally',
    petsPreference: 'No Preference',
    acPreference: 'No Preference',
    bathroomPreference: 'No Preference',
    workSchedule: 'Student Schedule',
    roomSharingPreference: '2-Sharing',
    dailyRoutine: 'Flexible',
    socialHabits: 'Balanced',
    additionalNotes: '',
  };
  return (
    <Action
      label="Save preferences"
      path="/preferences"
      method="PUT"
      done={reload}
      body={(values) => {
        if (values.minBudget > values.maxBudget) throw Error('Minimum budget exceeds maximum.');
        return values;
      }}
    >
      {Object.entries(defaults).map(([key, fallback]) => (
        <Field
          key={key}
          name={key}
          required={fallback !== ''}
          type={typeof fallback === 'number' ? 'number' : key.endsWith('Time') ? 'time' : 'text'}
          value={data?.[key.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())] ?? fallback}
        />
      ))}
    </Action>
  );
}

export function Privacy() {
  return (
    <>
      <h3>Devices</h3>
      <Records
        path="/auth/sessions"
        header={(_, reload) => (
          <Action
            label="Sign out other devices"
            path="/auth/sessions"
            method="DELETE"
            done={reload}
            confirm="Sign out all other devices?"
          />
        )}
        select={(data) =>
          data.sessions.map((s) => ({ ...s, current: s.id === data.currentSessionId }))
        }
      >
        {(s, reload) => (
          <>
            <strong>
              {s.device_name} · {s.browser}
            </strong>{' '}
            · {day(s.last_active_at)}
            {s.current ? (
              ' · Current session'
            ) : s.is_active ? (
              <Action
                path={'/auth/sessions/' + s.id}
                method="DELETE"
                label="Sign out device"
                done={reload}
              />
            ) : (
              ' · Signed out'
            )}
          </>
        )}
      </Records>
      <h3>Consent</h3>
      <Records path="/users/me/consents">
        {(c, reload) => (
          <>
            {c.purpose_id} · {c.granted ? 'Granted' : 'Declined'}
            {!['core_platform', 'identity_verification'].includes(c.purpose_id) && (
              <Action
                label={c.granted ? 'Withdraw' : 'Grant'}
                path="/users/me/consents"
                method="PUT"
                done={reload}
                body={{ purposeId: c.purpose_id, granted: !c.granted }}
              />
            )}
          </>
        )}
      </Records>
      <h3>Privacy requests</h3>
      <Records
        path="/users/me/data-requests"
        header={(_, reload) => (
          <Action path="/users/me/data-requests" label="Submit request" done={reload} reset>
            <Field
              name="requestType"
              options={['Data Access', 'Data Correction', 'Account & Data Deletion']}
            />
            <Field name="details" />
          </Action>
        )}
      >
        {(r) => (
          <>
            {r.request_type} · {r.status}
            {r.status === 'Ready for Download' && (
              <Action
                label="Download account data"
                run={async () => {
                  const [profile, history, preferences, consents] = await Promise.all(
                    ['/users/me', '/users/me/history', '/preferences', '/users/me/consents'].map(
                      (path) => api(path)
                    )
                  );
                  const link = document.createElement('a');
                  link.href = URL.createObjectURL(
                    new Blob(
                      [JSON.stringify({ profile, history, preferences, consents }, null, 2)],
                      { type: 'application/json' }
                    )
                  );
                  link.download = 'cozykin-account.json';
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
                }}
              />
            )}
          </>
        )}
      </Records>
      <h3>Appeals</h3>
      <Records
        path="/users/me/appeals"
        header={(_, reload) => (
          <Action path="/users/me/appeals" label="Submit appeal" done={reload} reset>
            <Field name="reason" />
            <Field name="details" />
          </Action>
        )}
      >
        {(r) => (
          <>
            {r.reason} · {r.status}
          </>
        )}
      </Records>
    </>
  );
}

export function Documents({ userId }) {
  return (
    <Records path={'/verification/admin/' + userId + '/documents'}>
      {(doc) => (
        <Action
          label={'View ' + doc.doc_role + ' · ' + day(doc.created_at)}
          run={async () => {
            const blob = await api('/verification/documents/' + doc.id, { binary: true });
            const url = URL.createObjectURL(blob);
            window.open(url, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          }}
        />
      )}
    </Records>
  );
}
