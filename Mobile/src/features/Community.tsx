import { useContext, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { origin, Review } from '../api/client';
import { Action, cash, day, Flow, List, Resource, snake } from '../components/data';
import { Btn, Card, colors, s } from '../components/ui';

type Profile = {
  id: string;
  fullName: string;
  city: string;
  preferredLocation: string;
  userCategory: string;
  eligibleForRequest: boolean;
  compatibilityPercentage: number;
  preferences: { maxBudget: number };
};
type Request = {
  id: string;
  sender_id: string;
  sender_name: string;
  receiver_name: string;
  status: string;
};
type Conversation = {
  match_id: string;
  partner_name: string;
  partner_id: string;
  last_message: string;
};
type Message = {
  id: string;
  sender_id: string;
  message_text: string;
  attachment_url?: string;
  created_at: string;
};
type Inbox = {
  unreadCount: number;
  notifications: {
    id: string;
    title: string;
    message: string;
    created_at: string;
    is_read: number;
  }[];
};

const defaults = {
  minBudget: '5000',
  maxBudget: '15000',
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
const choices = {
  foodHabits: ['Vegetarian', 'Non-Vegetarian', 'Vegan', 'Eggetarian', 'No Preference'],
  smokingPreference: ['Smoker', 'Non-Smoker', 'No Preference'],
  drinkingPreference: ['Drinker', 'Non-Drinker', 'Occasionally', 'No Preference'],
  cleanliness: ['Very Clean', 'Moderate', 'Flexible'],
  noisePreference: ['Quiet Environment', 'Moderate Noise', 'No Preference'],
  visitorsPreference: ['Allowed', 'Not Allowed', 'Occasionally', 'No Preference'],
  petsPreference: ['Pets Allowed', 'Pets Not Allowed', 'No Preference'],
  acPreference: ['AC Required', 'Non-AC', 'No Preference'],
  bathroomPreference: ['Attached', 'Shared', 'No Preference'],
  workSchedule: ['Day Shift', 'Night Shift', 'Flexible', 'Student Schedule'],
};
export function Preferences() {
  return (
    <Resource<Record<string, string | number> | null> path="/preferences">
      {(data) => (
        <Card>
          <Text style={s.text}>Set a monthly budget in rupees and use 24-hour times (HH:MM).</Text>
          <Action
            title="Save preferences"
            path="/preferences"
            method="PUT"
            fields={Object.keys(defaults)}
            choices={choices}
            optional={['preferredLocation', 'additionalNotes']}
            initial={Object.fromEntries(
              Object.entries(defaults).map(([k, v]) => [k, String(data?.[snake(k)] ?? v)])
            )}
            body={(v) => {
              const minBudget = Number(v.minBudget),
                maxBudget = Number(v.maxBudget);
              if (
                !Number.isFinite(minBudget) ||
                !Number.isFinite(maxBudget) ||
                minBudget < 0 ||
                minBudget > maxBudget
              )
                throw Error('Check the budget range.');
              if ([v.sleepingTime, v.wakeUpTime].some((t) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))
                throw Error('Enter times as HH:MM.');
              return { ...v, minBudget, maxBudget };
            }}
          />
        </Card>
      )}
    </Resource>
  );
}
export function Roommates() {
  const { go } = useContext(Flow);
  return (
    <>
      <View style={s.row}>
        {['Preferences', 'Matches', 'Messages'].map((t) => (
          <Btn key={t} light title={t} onPress={() => go(t)} />
        ))}
      </View>
      <Resource<Review> path="/verification/status">
        {(r) =>
          r.status !== 'Verified' ? (
            <Btn title="Complete identity verification" onPress={() => go('Identity')} />
          ) : (
            <List<Profile>
              path="/roommates/find"
              empty="No new same-gender profiles. Check your gender in Profile or view existing requests in Matches."
            >
              {(p, reload) => (
                <>
                  <Text style={s.label}>{p.compatibilityPercentage}% COMPATIBLE</Text>
                  <Text style={s.name}>{p.fullName}</Text>
                  <Text style={s.text}>
                    {[
                      p.userCategory,
                      p.preferredLocation || p.city,
                      p.preferences.maxBudget != null
                        ? 'Up to ' + cash(p.preferences.maxBudget)
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {p.eligibleForRequest ? (
                    <Action
                      title="Send request"
                      path="/roommates/requests"
                      body={{ receiverId: p.id }}
                      done={reload}
                    />
                  ) : (
                    <Text style={s.text}>Requires overlapping budgets and 50% compatibility.</Text>
                  )}
                  <Action
                    light
                    confirm
                    title="Block profile"
                    path="/roommates/block"
                    body={{ targetUserId: p.id }}
                    done={reload}
                  />
                </>
              )}
            </List>
          )
        }
      </Resource>
    </>
  );
}
export function Matches({ id }: { id: string }) {
  const { go } = useContext(Flow);
  return (
    <>
      <Btn light title="Open conversations" onPress={() => go('Messages')} />
      <List<Request>
        path="/roommates/requests"
        empty="No match requests. Find new profiles in Roommates."
      >
        {(r, reload) => {
          const sent = r.sender_id === id;
          const accept = sent ? r.status === 'ReceiverAccepted' : r.status === 'Pending';
          return (
            <>
              <Text style={s.name}>{sent ? r.receiver_name : r.sender_name}</Text>
              <Text style={s.text}>
                {sent ? 'Sent' : 'Received'} · {r.status}
              </Text>
              {['Pending', 'ReceiverAccepted'].includes(r.status) &&
                [...(accept ? ['Accept'] : []), sent ? 'Cancel' : 'Reject'].map((decision) => (
                  <Action
                    key={decision}
                    title={decision}
                    confirm
                    path={'/roommates/requests/' + r.id + '/respond'}
                    method="PATCH"
                    body={{ decision }}
                    done={reload}
                  />
                ))}
            </>
          );
        }}
      </List>
    </>
  );
}
export function Messages() {
  const [thread, open] = useState<Conversation>();
  if (!thread)
    return (
      <Resource<Conversation[]> path="/chat/conversations">
        {(rows) =>
          rows.length ? (
            rows.map((r) => (
              <Card key={r.match_id}>
                <Text style={s.name}>{r.partner_name}</Text>
                <Text numberOfLines={2} style={s.text}>
                  {r.last_message || 'Start a conversation'}
                </Text>
                <Btn title="Open chat" onPress={() => open(r)} />
              </Card>
            ))
          ) : (
            <Text style={s.text}>When both people accept, your conversation appears here.</Text>
          )
        }
      </Resource>
    );
  const path = '/chat/' + thread.match_id + '/messages';
  return (
    <>
      <Btn light title="All conversations" onPress={() => open(undefined)} />
      <Text style={s.name}>{thread.partner_name}</Text>
      <Resource<Message[]> path={path} poll={10000}>
        {(rows, reload) => (
          <>
            {!rows.length && <Text style={s.text}>Say hello to your new roommate.</Text>}
            {rows.map((r) => {
              const mine = r.sender_id !== thread.partner_id;
              return (
                <View
                  key={r.id}
                  style={{
                    alignSelf: mine ? 'flex-end' : 'flex-start',
                    maxWidth: '90%',
                    gap: 5,
                    padding: 13,
                    borderRadius: 16,
                    backgroundColor: mine ? colors.pale : 'white',
                  }}
                >
                  <Text style={s.label}>
                    {mine ? 'You' : thread.partner_name} · {day(r.created_at)}
                  </Text>
                  {!!r.message_text && <Text style={s.text}>{r.message_text}</Text>}
                  {r.attachment_url?.startsWith('/uploads/public/') && (
                    <Image
                      source={{ uri: origin + r.attachment_url }}
                      style={{ width: 180, height: 150 }}
                    />
                  )}
                </View>
              );
            })}
            <Action title="Send message" fields={['messageText']} path={path} done={reload} />
            <Action
              title="Block partner"
              confirm
              light
              path="/roommates/block"
              body={{ targetUserId: thread.partner_id }}
              done={() => open(undefined)}
            />
          </>
        )}
      </Resource>
    </>
  );
}
export function Notifications() {
  return (
    <Resource<Inbox> path="/notifications">
      {(data, reload) => (
        <>
          <Text style={s.name}>{data.unreadCount} unread</Text>
          {data.unreadCount > 0 && (
            <Action
              title="Mark all read"
              path="/notifications/read-all"
              method="PATCH"
              done={reload}
            />
          )}
          {!data.notifications.length && <Text style={s.text}>Your inbox is empty.</Text>}
          {data.notifications.map((r) => (
            <Card key={r.id}>
              <Text style={s.label}>
                {r.is_read ? 'READ' : 'NEW'} · {day(r.created_at)}
              </Text>
              <Text style={s.name}>{r.title}</Text>
              <Text style={s.text}>{r.message}</Text>
              <View style={s.row}>
                {!r.is_read && (
                  <Action
                    title="Mark read"
                    method="PATCH"
                    path={'/notifications/' + r.id + '/read'}
                    done={reload}
                  />
                )}
                <Action
                  light
                  title="Dismiss"
                  method="DELETE"
                  path={'/notifications/' + r.id}
                  done={reload}
                />
              </View>
            </Card>
          ))}
        </>
      )}
    </Resource>
  );
}
