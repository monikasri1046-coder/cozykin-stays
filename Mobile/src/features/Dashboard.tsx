import { useContext, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Resident } from '../api/client';
import { Flow } from '../components/data';
import { Btn, Card, colors, s } from '../components/ui';
import { Profile, Contact, Security, Privacy, Requests, Recovery } from './Account';
import { MyStay, Notices, Payments, Replacements, Reviews } from './Stay';
import { Matches, Roommates, Messages, Preferences, Notifications } from './Community';

const groups = [
  ['Stay & payments', 'My stay', 'Notices', 'Replacements', 'Payments', 'Reviews'],
  ['Community', 'Roommates', 'Preferences', 'Matches', 'Messages'],
  ['Personal', 'Profile', 'Notifications', 'Security', 'Privacy'],
  ['Help', 'Complaints', 'Appeals', 'Contact'],
];

export function Dashboard() {
  const { go, busy } = useContext(Flow);
  return (
    <>
      <Text style={s.title}>Your dashboard</Text>
      <Text style={s.text}>Manage your stay, connect with roommates and get support.</Text>
      {groups.map(([heading, ...names]) => (
        <Card key={heading}>
          <Text style={s.label}>{heading.toUpperCase()}</Text>
          {names.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              onPress={() => go(name)}
              disabled={busy}
              style={({ pressed }) => ({
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingVertical: 9,
                backgroundColor: pressed ? colors.pale : 'white',
              })}
            >
              <Text style={{ color: colors.ink, fontSize: 17, fontWeight: '600' }}>{name}</Text>
              <Text style={{ color: colors.teal, fontSize: 18 }}>›</Text>
            </Pressable>
          ))}
        </Card>
      ))}
    </>
  );
}
export function Feature({
  tab,
  user,
  rename,
}: {
  tab: string;
  user?: Resident;
  rename: (name: string) => void;
}) {
  const { go, busy } = useContext(Flow);
  const [revision, reload] = useState(0);
  const screens: Record<string, React.ReactNode> = {
    Contact: <Contact />,
    'Forgot password': <Recovery />,
  };
  if (user)
    Object.assign(screens, {
      'My stay': <MyStay />,
      Notices: <Notices />,
      Replacements: <Replacements />,
      Payments: <Payments />,
      Reviews: <Reviews />,
      Roommates: <Roommates />,
      Preferences: <Preferences />,
      Matches: <Matches id={user.id} />,
      Messages: <Messages />,
      Profile: <Profile rename={rename} />,
      Notifications: <Notifications />,
      Security: <Security />,
      Privacy: <Privacy />,
      Complaints: <Requests kind="complaints" />,
      Appeals: <Requests kind="appeals" />,
    });
  if (!screens[tab]) return null;
  return (
    <>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <Btn
          light
          title={user ? '‹ Dashboard' : '‹ Sign in'}
          onPress={() => go(user ? 'Dashboard' : 'Account')}
          disabled={busy}
        />
        <Btn light title="Refresh" disabled={busy} onPress={() => reload((n) => n + 1)} />
      </View>
      <Text style={s.title}>{tab}</Text>
      <View key={revision} style={{ gap: 14 }}>
        {screens[tab]}
      </View>
    </>
  );
}
