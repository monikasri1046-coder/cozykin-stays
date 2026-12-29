import { useState } from 'react';
import { Text, View } from 'react-native';
import { api, Resident, session } from '../api/client';
import { Btn, Card, Consent, Input, s } from '../components/ui';

export default function Auth({
  enter,
  run,
}: {
  enter: (u: Resident) => void;
  run: (job: () => Promise<void>) => Promise<void> | void;
}) {
  const [gender, setGender] = useState('Prefer not to say');
  const [page, setPage] = useState('login');
  const [email, setEmail] = useState(''),
    [mobile, setMobile] = useState(''),
    [password, setPassword] = useState('');
  const [fullName, setName] = useState(''),
    [dob, setDob] = useState(''),
    [agree, setAgree] = useState(false);
  const [message, say] = useState('');
  const [codes, update] = useState<Record<string, string>>({});
  const [verified, mark] = useState<Record<string, boolean>>({});
  const targets = { email: email.trim(), mobile: mobile.trim() };
  async function login() {
    const result = await api<{ user: Resident; accessToken: string }>('/auth/login', {
      identifier: email.trim(),
      password,
    });
    session(result.accessToken);
    if (result.user.role !== 'user') {
      try {
        await api('/auth/logout', {});
      } finally {
        session();
      }
      throw Error('Use the web dashboard for staff accounts.');
    }
    setPassword('');
    enter(result.user);
  }
  async function register() {
    await api('/auth/register', {
      ...targets,
      gender,
      fullName: fullName.trim(),
      dob: dob.trim(),
      password,
      confirmPassword: password,
      termsAccepted: agree,
      privacyAccepted: agree,
      userCategory: 'Student',
    });
    setPage('otp');
    setPassword('');
    say('Account saved. Verify both contacts to continue.');
  }
  async function otp(channel: 'email' | 'mobile', send: boolean) {
    const result = await api<{ delivered: boolean; providerNotice?: string }>(
      '/auth/' + (send ? 'send' : 'verify') + '-' + channel + '-otp',
      {
        target: targets[channel],
        purpose: 'registration',
        ...(!send ? { otp: codes[channel] } : {}),
      }
    );
    if (send && !result?.delivered)
      throw Error(result?.providerNotice || 'Provider unavailable. Try later.');
    if (!send) mark({ ...verified, [channel]: true });
    say(send ? 'Code sent to ' + channel : channel + ' verified');
  }
  return (
    <Card>
      <Text style={s.label}>RESIDENT ACCESS</Text>
      <Text style={s.title}>
        {page === 'login'
          ? 'Welcome back'
          : page === 'otp'
            ? 'Verify contacts'
            : 'Student registration'}
      </Text>
      {!!message && <Text style={s.text}>{message}</Text>}
      {page === 'otp' ? (
        <>
          {(['email', 'mobile'] as const).map((channel) => (
            <View key={channel} style={{ gap: 8 }}>
              <Text style={s.name}>{targets[channel]}</Text>
              {verified[channel] ? (
                <Text style={s.label}>Verified</Text>
              ) : (
                <>
                  <Btn
                    light
                    title={'Send ' + channel + ' code'}
                    onPress={() => run(() => otp(channel, true))}
                  />
                  <Input
                    label="6-digit code"
                    keyboardType="number-pad"
                    maxLength={6}
                    value={codes[channel] || ''}
                    onChangeText={(c) => update({ ...codes, [channel]: c })}
                  />
                  <Btn title="Verify code" onPress={() => run(() => otp(channel, false))} />
                </>
              )}
            </View>
          ))}
          <Btn
            title="Finish registration"
            onPress={() =>
              run(async () => {
                await api('/auth/complete-registration', { email: targets.email });
                mark({});
                update({});
                setPage('login');
                say('Sign in to choose an identity review method.');
              })
            }
          />
        </>
      ) : (
        <>
          {page === 'register' && (
            <>
              <Text style={s.text}>
                Ages 18–40. If your Aadhaar photo is old, request a private review after sign-in.
              </Text>
              <Input label="Full name" value={fullName} onChangeText={setName} />
              <Text style={s.text}>
                Gender for rooms and matching · {gender}. Selection locks once declared.
              </Text>
              {['Male', 'Female', 'Other', 'Prefer not to say'].map((g) => (
                <Btn key={g} light={g !== gender} title={g} onPress={() => setGender(g)} />
              ))}
              <Input label="Birth date · YYYY-MM-DD" value={dob} onChangeText={setDob} />
            </>
          )}
          <Input
            label={page === 'login' ? 'Email or mobile' : 'Email'}
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          {page !== 'login' && (
            <Input
              label="Indian mobile number"
              value={mobile}
              keyboardType="phone-pad"
              onChangeText={setMobile}
            />
          )}
          {page !== 'resume' && (
            <Input label="Password" secureTextEntry value={password} onChangeText={setPassword} />
          )}
          {page === 'register' && (
            <>
              <Text style={s.text}>
                Use 8 or more characters with upper and lower case, a number and a symbol.
                Registration uses your contact details and date of birth for eligibility and
                verification.
              </Text>
              <Consent
                value={agree}
                set={setAgree}
                text="I accept the Cozykin terms and privacy policy."
              />
            </>
          )}
          <Btn
            title={
              page === 'register'
                ? 'Create account'
                : page === 'login'
                  ? 'Sign in'
                  : 'Continue to codes'
            }
            disabled={page === 'register' && !agree}
            onPress={() =>
              run(
                page === 'login'
                  ? login
                  : page === 'register'
                    ? register
                    : async () => {
                        mark({});
                        update({});
                        setPage('otp');
                      }
              )
            }
          />
          {page === 'login' && (
            <>
              <Btn
                light
                title="Create student account"
                onPress={() => {
                  say('');
                  setPassword('');
                  setPage('register');
                }}
              />
              <Btn
                light
                title="Resume OTP verification"
                onPress={() => {
                  say('');
                  setPage('resume');
                }}
              />
            </>
          )}
        </>
      )}
      {page !== 'login' && (
        <Btn
          light
          title="Back to sign in"
          onPress={() => {
            say('');
            setPassword('');
            setPage('login');
          }}
        />
      )}
    </Card>
  );
}
