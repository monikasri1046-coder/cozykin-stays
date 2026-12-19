import { useContext, useState, useEffect } from 'react';
import { Text } from 'react-native';
import { api } from '../api/client';
import { Action, day, Flow, List, Resource, snake } from '../components/data';
import { Btn, Card, Input, s } from '../components/ui';

const profileFields = [
  'fullName',
  'userCategory',
  'occupationDetails',
  'city',
  'locality',
  'preferredLocation',
];
export function Profile({ rename }: { rename: (name: string) => void }) {
  return (
    <Resource<Record<string, string>> path="/users/me">
      {(data, reload) => (
        <ProfileForm key={JSON.stringify(data)} data={data} rename={rename} reload={reload} />
      )}
    </Resource>
  );
}
function ProfileForm({
  data,
  rename,
  reload,
}: {
  data: Record<string, string>;
  rename: (name: string) => void;
  reload: () => void;
}) {
  useEffect(() => {
    rename(data.full_name);
  }, [data.full_name]);
  return (
    <>
      <Card>
        <Text style={s.name}>{data.full_name}</Text>
        <Text style={s.text}>
          {data.email} · {data.mobile}
        </Text>
        <Text style={s.label}>{data.verification_status}</Text>
        <Text style={s.text}>Gender · {data.gender}. Selection locks once declared.</Text>
        <Action
          title="Save profile"
          path="/users/me"
          method="PUT"
          fields={
            !data.gender || data.gender === 'Prefer not to say'
              ? [...profileFields, 'gender']
              : profileFields
          }
          optional={profileFields.slice(2)}
          initial={Object.fromEntries(profileFields.map((k) => [k, data[snake(k)] || '']))}
          choices={{
            gender: ['Prefer not to say', 'Male', 'Female', 'Other'],
            userCategory: ['Student', 'Employee', 'Fresh Graduate', 'Self-Employed', 'Other'],
          }}
          done={reload}
        />
      </Card>
    </>
  );
}
type SessionList = {
  currentSessionId: string;
  sessions: {
    id: string;
    device_name: string;
    browser: string;
    is_active: number;
    last_active_at: string;
  }[];
};
export function Security() {
  return (
    <>
      <Card>
        <Text style={s.name}>Change password</Text>
        <Action
          title="Change password"
          fields={['currentPassword', 'newPassword']}
          path="/auth/change-password"
        />
      </Card>
      <Resource<SessionList> path="/auth/sessions">
        {(data, reload) => (
          <>
            <Action
              light
              title="Sign out other devices"
              confirm
              path="/auth/sessions"
              method="DELETE"
              done={reload}
            />
            {data.sessions.map((r) => (
              <Card key={r.id}>
                <Text style={s.name}>
                  {r.device_name || 'Device'} · {r.browser || 'App'}
                </Text>
                <Text style={s.text}>Last used {day(r.last_active_at)}</Text>
                {r.id === data.currentSessionId ? (
                  <Text style={s.label}>This device</Text>
                ) : r.is_active ? (
                  <Action
                    confirm
                    title="Sign out device"
                    path={'/auth/sessions/' + r.id}
                    method="DELETE"
                    done={reload}
                  />
                ) : (
                  <Text style={s.text}>Signed out</Text>
                )}
              </Card>
            ))}
          </>
        )}
      </Resource>
    </>
  );
}
type Request = {
  id: string;
  request_type: string;
  status: string;
  reason: string;
  details: string;
  description: string;
  resolution_notes: string;
  category: string;
};
export function Privacy() {
  return (
    <>
      <Text style={s.name}>Your consent</Text>
      <Resource<{ purpose_id: string; granted: number }[]> path="/users/me/consents">
        {(rows, reload) =>
          rows.map((r) => (
            <Card key={r.purpose_id}>
              <Text style={s.text}>
                {r.purpose_id.replace(/_/g, ' ')} · {r.granted ? 'Granted' : 'Declined'}
              </Text>
              {!['core_platform', 'identity_verification'].includes(r.purpose_id) && (
                <Action
                  title={r.granted ? 'Withdraw' : 'Grant'}
                  confirm
                  method="PUT"
                  path="/users/me/consents"
                  body={{ purposeId: r.purpose_id, granted: !r.granted }}
                  done={reload}
                />
              )}
            </Card>
          ))
        }
      </Resource>
      <Requests kind="privacy" />
    </>
  );
}
export function Requests({ kind }: { kind: 'privacy' | 'complaints' | 'appeals' }) {
  const path =
    kind === 'privacy'
      ? '/users/me/data-requests'
      : kind === 'complaints'
        ? '/reviews/complaints'
        : '/users/me/appeals';
  const fields =
    kind === 'privacy'
      ? ['requestType', 'details']
      : kind === 'complaints'
        ? ['category', 'description']
        : ['reason', 'details'];
  return (
    <Resource<Request[]> path={kind === 'complaints' ? path + '/my' : path}>
      {(rows, reload) => (
        <>
          <Card>
            <Text style={s.name}>
              {kind === 'privacy'
                ? 'Data request'
                : kind === 'complaints'
                  ? 'Report an issue'
                  : 'Request another review'}
            </Text>
            <Action
              title="Submit request"
              path={path}
              fields={fields}
              confirm
              done={reload}
              choices={{
                requestType: ['Data Access', 'Data Correction', 'Account & Data Deletion'],
              }}
            />
          </Card>
          <Text style={s.name}>Previous requests</Text>
          {!rows.length && <Text style={s.text}>No previous requests.</Text>}
          {rows.map((r) => (
            <Card key={r.id}>
              <Text style={s.label}>{r.status}</Text>
              <Text style={s.name}>{r.request_type || r.category || r.reason}</Text>
              <Text style={s.text}>{r.details || r.description}</Text>
              {!!r.resolution_notes && <Text style={s.text}>{r.resolution_notes}</Text>}
            </Card>
          ))}
        </>
      )}
    </Resource>
  );
}
export function Contact() {
  return (
    <Card>
      <Text style={s.name}>Contact the team</Text>
      <Text style={s.text}>
        Send a question to the accommodation team. Leave private ID numbers out of the message.
      </Text>
      <Action
        title="Send enquiry"
        fields={['name', 'email', 'phone', 'subject', 'message']}
        optional={['phone']}
        path="/contact"
      />
    </Card>
  );
}
export function Recovery() {
  const { go, run } = useContext(Flow);
  const [email, set] = useState('');
  const [target, sent] = useState('');
  const [otp, code] = useState('');
  const [password, update] = useState('');
  return (
    <Card>
      <Input
        label="Registered email"
        value={email}
        onChangeText={(v) => {
          set(v);
          sent('');
        }}
        keyboardType="email-address"
      />
      <Btn
        title="Request reset code"
        disabled={!email.trim()}
        onPress={() =>
          run(async () => {
            await api('/auth/forgot-password', { identifier: email.trim() });
            sent(email.trim());
          })
        }
      />
      {!!target && (
        <>
          <Text style={s.text}>
            If the account exists, check your email for the six-digit code.
          </Text>
          <Input
            label="Email code"
            value={otp}
            onChangeText={code}
            keyboardType="number-pad"
            maxLength={6}
          />
          <Input label="New password" secureTextEntry value={password} onChangeText={update} />
          <Btn
            title="Reset and return to sign in"
            onPress={() =>
              run(async () => {
                await api('/auth/reset-password', { email: target, otp, newPassword: password });
                go('Account');
              })
            }
          />
        </>
      )}
    </Card>
  );
}
