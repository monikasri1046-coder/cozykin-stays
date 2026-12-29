import { useContext, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Booking, origin } from '../api/client';
import { Action, cash, day, Flow, List, Resource } from '../components/data';
import { Btn, Card, Consent, s } from '../components/ui';
import { Deposit } from './Deposit';

type Stay = {
  id: string;
  booking_id: string;
  room_name: string;
  location: string;
  bed_number: string;
  monthly_rent: number;
  checkout_id?: string;
};
type Feedback = {
  id: string;
  overall_rating: number;
  written_feedback: string;
  moderation_status: string;
  room_name: string;
};
type Notice = {
  id: string;
  status: string;
  reason: string;
  leaving_date: string;
  notes: string;
  expected_leaving_date: string;
  emergency_reason: string;
};
type Candidate = { userId: string; fullName: string; compatibilityPercentage: number };
type Replacement = {
  id: string;
  room_number: string;
  status: string;
  reason: string;
  expected_leaving_date: string;
};
type Invite = {
  id: string;
  room_name: string;
  invitation_status: string;
  replacement_request_id: string;
};
type Payment = {
  id: string;
  status: string;
  amount: number;
  payment_purpose: string;
  created_at: string;
  reason: string;
};
type Detail = {
  address: string;
  description: string;
  house_rules: string;
  amenities: string[];
  images: { id: string; image_url: string }[];
};

export function RoomDetail({ id }: { id: string }) {
  const path = '/rooms/' + encodeURIComponent(id);
  return (
    <Resource<Detail> path={path}>
      {(r) => (
        <>
          <Text style={s.text}>{r.address}</Text>
          {r.images.map((i) =>
            i.image_url.startsWith('/uploads/public/') ? (
              <Image
                key={i.id}
                source={{ uri: origin + i.image_url }}
                style={{ height: 160, borderRadius: 12, backgroundColor: '#e2eaeb' }}
              />
            ) : null
          )}
          <Text style={s.text}>
            {[r.description, r.amenities.join(' · '), r.house_rules].filter(Boolean).join('\n')}
          </Text>
          <Text style={s.label}>RESIDENT REVIEWS</Text>
          <List<Feedback> path={'/reviews/room/' + id} empty="No published reviews yet.">
            {(f) => (
              <Text style={s.text}>
                {f.overall_rating}/5 · {f.written_feedback}
              </Text>
            )}
          </List>
        </>
      )}
    </Resource>
  );
}

export function BookingActions({
  booking: b,
  reload,
}: {
  booking: Booking;
  reload: () => Promise<void>;
}) {
  const [agree, set] = useState(false);
  const { go } = useContext(Flow);
  if (b.status === 'Completed')
    return (
      <>
        <Text style={s.text}>Rate each area from 1 to 5.</Text>
        <Action
          title="Submit review"
          path="/reviews"
          fields={[
            'cleanlinessRating',
            'communicationRating',
            'responsibilityRating',
            'overallRating',
            'writtenFeedback',
          ]}
          body={(v) => ({
            bookingId: b.id,
            ...Object.fromEntries(
              Object.entries(v).map(([k, value]) => [
                k,
                k.endsWith('Rating') ? Number(value) : value,
              ])
            ),
          })}
          done={() => go('Reviews')}
        />
      </>
    );
  const cancel = (
    <Action
      path={'/bookings/' + b.id + '/cancel'}
      title="Cancel booking"
      light
      confirm
      done={reload}
    />
  );
  if (b.status === 'Confirmed')
    return (
      <Resource<Stay[]> path="/stay/current">
        {(rows) =>
          rows.some((m) => m.booking_id === b.id) ? (
            <Btn title="View my stay" onPress={() => go('My stay')} />
          ) : b.check_in_open === false ? (
            <>
              <Text style={s.text}>Check-in opens on {b.join_day} (India time).</Text>
              {cancel}
            </>
          ) : (
            <>
              <Consent value={agree} set={set} text="I accept the check-in agreement" />
              {agree && (
                <Action
                  title="Check in"
                  path="/stay/check-in"
                  body={{ bookingId: b.id, agreementAccepted: true }}
                  done={() => go('My stay')}
                />
              )}
              {cancel}
            </>
          )
        }
      </Resource>
    );
  if (b.status === 'Payment Pending')
    return (
      <>
        <Deposit booking={b} reload={reload} />
        {cancel}
      </>
    );
  return b.status === 'Pending' ? cancel : null;
}

export function MyStay() {
  const { go } = useContext(Flow);
  return (
    <>
      <List<Stay> path="/stay/current" empty="No current stay. Check in from a confirmed booking.">
        {(m, reload) => (
          <>
            <Text style={s.name}>
              {m.room_name} · Bed {m.bed_number}
            </Text>
            <Text style={s.text}>
              {m.location} · {cash(m.monthly_rent)} per month
            </Text>
            {m.checkout_id ? (
              <Text style={s.label}>Checkout awaiting review</Text>
            ) : (
              <Action
                path="/stay/check-out"
                title="Request checkout"
                confirm
                fields={['requestedLeavingDate', 'reason']}
                body={{ bookingId: m.booking_id }}
                done={reload}
              />
            )}
            <Card>
              <Text style={s.name}>Give notice</Text>
              <Action
                title="Submit notice"
                path="/leave-requests"
                fields={['leavingDate', 'reason']}
                body={{ bookingId: m.booking_id }}
                done={() => go('Notices')}
              />
            </Card>
            <Card>
              <Text style={s.name}>Emergency leave</Text>
              <Action
                title="Submit emergency request"
                path="/stay/emergency-leave"
                fields={['expectedLeavingDate', 'emergencyReason', 'additionalDetails']}
                optional={['additionalDetails']}
                body={{ bookingId: m.booking_id }}
                done={() => go('Notices')}
              />
            </Card>
          </>
        )}
      </List>
      {['Bookings', 'Notices', 'Replacements'].map((t) => (
        <Btn key={t} title={t} light onPress={() => go(t)} />
      ))}
    </>
  );
}
export function Notices() {
  return (
    <>
      <List<Notice> path="/leave-requests" empty="No notices submitted.">
        {(r, reload) => (
          <>
            <Text style={s.name}>
              {day(r.leaving_date)} · {r.status}
            </Text>
            <Text style={s.text}>
              {r.reason} {r.notes}
            </Text>
            {r.status === 'More information' && (
              <Action
                title="Reply"
                path={'/leave-requests/' + r.id}
                method="PATCH"
                fields={['reason']}
                initial={{ reason: r.reason }}
                done={reload}
              />
            )}
            {['Pending', 'More information'].includes(r.status) && (
              <Action
                title="Withdraw notice"
                path={'/leave-requests/' + r.id}
                method="PATCH"
                body={{ status: 'Withdrawn' }}
                confirm
                done={reload}
              />
            )}
          </>
        )}
      </List>
      <Text style={s.name}>Emergency requests</Text>
      <List<Notice> path="/stay/emergency-leave">
        {(r) => (
          <Text style={s.text}>
            {r.status} · {day(r.expected_leaving_date)} · {r.emergency_reason}
          </Text>
        )}
      </List>
    </>
  );
}
export function Replacements() {
  return (
    <>
      <Resource<Replacement[]> path="/replacements/my-workflow">
        {(rows, reload) => (
          <>
            <Card>
              <Action
                title="Request replacement"
                path="/replacements"
                fields={['expectedLeavingDate', 'reason']}
                done={reload}
              />
            </Card>
            {rows.map((r) => (
              <Card key={r.id}>
                <Text style={s.name}>
                  {r.room_number} · {r.status}
                </Text>
                <Text style={s.text}>
                  {day(r.expected_leaving_date)} · {r.reason}
                </Text>
                {r.status === 'Matching' && (
                  <Resource<Candidate[]> path={'/replacements/' + r.id + '/candidates'}>
                    {(people) =>
                      people.length ? (
                        people.map((c) => (
                          <Action
                            key={c.userId}
                            title={'Invite ' + c.fullName + ' · ' + c.compatibilityPercentage + '%'}
                            path={'/replacements/' + r.id + '/invite'}
                            body={{
                              candidateUserId: c.userId,
                              compatibilityScore: c.compatibilityPercentage,
                            }}
                            done={reload}
                            confirm
                          />
                        ))
                      ) : (
                        <Text>No candidates yet.</Text>
                      )
                    }
                  </Resource>
                )}
              </Card>
            ))}
          </>
        )}
      </Resource>
      <Text style={s.name}>Invitations</Text>
      <List<Invite> path="/replacements/invitations">
        {(r, reload) => (
          <>
            <Text style={s.text}>
              {r.room_name} · {r.invitation_status}
            </Text>
            {r.invitation_status === 'Invited' &&
              ['Accepted', 'Rejected'].map((decision) => (
                <Action
                  key={decision}
                  title={decision === 'Accepted' ? 'Accept' : 'Decline'}
                  path={'/replacements/' + r.replacement_request_id + '/candidate-respond'}
                  method="PATCH"
                  body={{ decision }}
                  confirm
                  done={reload}
                />
              ))}
          </>
        )}
      </List>
    </>
  );
}
export function Payments() {
  const [rev, bump] = useState(0);
  return (
    <>
      <List<Payment> path="/payments/my" empty="No payments yet.">
        {(p) => (
          <>
            <Text style={s.name}>
              {cash(p.amount)} · {p.status}
            </Text>
            <Text style={s.text}>
              {p.payment_purpose} · {day(p.created_at)}
            </Text>
            {p.status === 'Paid' && (
              <Action
                title="Request refund"
                path="/payments/refunds"
                fields={['amount', 'reason']}
                confirm
                body={(v) => ({ paymentId: p.id, reason: v.reason, amount: Number(v.amount) })}
                done={() => bump((n) => n + 1)}
              />
            )}
          </>
        )}
      </List>
      <Text style={s.name}>Refund history</Text>
      <List<Payment> key={rev} path="/payments/refunds">
        {(r) => (
          <Text style={s.text}>
            {cash(r.amount)} · {r.status} · {r.reason}
          </Text>
        )}
      </List>
    </>
  );
}
export function Reviews() {
  return (
    <List<Feedback> path="/reviews/my" empty="Review your completed stay from Bookings.">
      {(r) => (
        <>
          <Text style={s.name}>
            {r.room_name} · {r.overall_rating}/5
          </Text>
          <Text style={s.text}>
            {r.written_feedback} · {r.moderation_status}
          </Text>
        </>
      )}
    </List>
  );
}
