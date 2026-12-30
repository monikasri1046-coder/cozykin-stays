import React from 'react';
import { Action, Decision, Field, Records, api, day, money, useResource } from './shared';

async function payDeposit(booking) {
  const order = await api('/payments/orders', {
    method: 'POST',
    body: {
      bookingId: booking.id,
      paymentPurpose: 'BookingDeposit',
      amount: booking.security_deposit,
      idempotencyKey: 'deposit-' + booking.id,
    },
  });
  if (!order.gatewayConfigured)
    throw Error('Online payment is unavailable. Your booking remains pending.');
  if (!window.Razorpay)
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      const fail = () => {
        clearTimeout(timer);
        script.remove();
        reject(Error('Payment checkout could not load. Please retry.'));
      };
      const timer = setTimeout(fail, 15000);
      script.onload = () => {
        clearTimeout(timer);
        if (window.Razorpay) resolve();
        else fail();
      };
      script.onerror = fail;
      document.head.append(script);
    });
  const receipt = await new Promise((resolve, reject) => {
    const checkout = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: 'Cozykin Stays',
      description: order.keyId.startsWith('rzp_test_')
        ? 'Test payment: choose Netbanking, or UPI ID success@razorpay'
        : 'Booking deposit',
      handler: resolve,
      modal: { ondismiss: () => reject(Error('Checkout closed.')) },
    });
    checkout.open();
  });
  if (receipt.razorpay_order_id !== order.orderId)
    throw Error('Unexpected payment reference. Check payment history before retrying.');
  const result = await api('/payments/verify', {
    method: 'POST',
    body: {
      orderId: receipt.razorpay_order_id,
      paymentId: receipt.razorpay_payment_id,
      signature: receipt.razorpay_signature,
    },
  });
  if (!['Settled', 'Already settled'].includes(result.outcome)) {
    window.location.assign('?tab=Payments');
  }
}

export function Bookings({ admin }) {
  const stay = useResource(admin ? null : '/stay/current');
  if (!admin && stay.pending) return stay.pending;
  return (
    <Records path={admin ? '/admin/bookings' : '/bookings/my'}>
      {(b, reload) => (
        <>
          <h3>
            {b.room_name} · {b.status}
          </h3>
          <p>
            {b.full_name || b.location} · {b.join_day || day(b.joining_date)} ·{' '}
            {b.stay_duration_months} months
          </p>
          <p>
            {money(b.monthly_rent)} / month · {money(b.security_deposit)} deposit
          </p>
          <p>{b.admin_notes}</p>
          {admin ? (
            b.status === 'Pending' && (
              <Decision
                path={'/bookings/admin/' + b.id + '/review'}
                choices={['Approved', 'Rejected']}
                done={reload}
              />
            )
          ) : (
            <>
              {b.status === 'Payment Pending' && (
                <Action run={() => payDeposit(b)} label="Pay deposit" done={reload} />
              )}
              {(['Pending', 'Payment Pending'].includes(b.status) ||
                (b.status === 'Confirmed' && !stay.data.some((m) => m.booking_id === b.id))) && (
                <Action
                  path={'/bookings/' + b.id + '/cancel'}
                  confirm="Cancel this booking?"
                  label="Cancel booking"
                  done={reload}
                />
              )}
              {b.status === 'Confirmed' &&
                !stay.data.some((m) => m.booking_id === b.id) &&
                (b.check_in_open === false ? (
                  <p>Check-in opens on {b.join_day} (India time).</p>
                ) : (
                  <Action path="/stay/check-in" multipart label="Check in" done={stay.reload}>
                    <input type="hidden" name="bookingId" value={b.id} />
                    <Field
                      type="file"
                      name="conditionPhotos"
                      multiple
                      required={false}
                      accept="image/*"
                    />
                    <Field
                      type="checkbox"
                      name="agreementAccepted"
                      value="true"
                      label="I accept the check-in agreement"
                    />
                  </Action>
                ))}
              {b.status === 'Completed' && (
                <details>
                  <summary>Review stay</summary>
                  <Action path="/reviews" body={{ bookingId: b.id }} label="Submit review">
                    {[
                      'cleanlinessRating',
                      'communicationRating',
                      'responsibilityRating',
                      'overallRating',
                    ].map((name) => (
                      <Field key={name} name={name} type="number" min="1" max="5" />
                    ))}
                    <Field name="writtenFeedback" />
                  </Action>
                </details>
              )}
            </>
          )}
        </>
      )}
    </Records>
  );
}

export function Stay() {
  return (
    <>
      <Records path="/stay/current" empty="No current stay. Check in from Bookings.">
        {(s, reload) => (
          <>
            <h3>
              {s.room_name} · Bed {s.bed_number}
            </h3>
            <p>
              {s.location} · {money(s.monthly_rent)} per month · {s.status}
            </p>
            {s.checkout_id ? (
              <p>Checkout pending · {s.checkout_id}</p>
            ) : (
              <Action path="/stay/check-out" multipart label="Request checkout" done={reload}>
                <input type="hidden" name="bookingId" value={s.booking_id} />
                <Field name="requestedLeavingDate" type="date" />
                <Field name="reason" />
                <Field name="finalPhotos" type="file" accept="image/*" multiple required={false} />
              </Action>
            )}
            <details>
              <summary>Give notice</summary>
              <Action
                path="/leave-requests"
                body={{ bookingId: s.booking_id }}
                label="Submit notice"
                done={() => window.location.assign('?tab=Notices')}
              >
                <Field name="leavingDate" type="date" />
                <Field name="reason" maxLength={500} />
              </Action>
            </details>
            <details>
              <summary>Emergency leave</summary>
              <Action
                path="/stay/emergency-leave"
                body={{ bookingId: s.booking_id }}
                label="Submit emergency request"
                done={() => window.location.reload()}
              >
                <Field name="emergencyReason" />
                <Field name="expectedLeavingDate" type="date" />
                <Field name="additionalDetails" required={false} />
              </Action>
            </details>
          </>
        )}
      </Records>
      <h3>Emergency requests</h3>
      <Records path="/stay/emergency-leave">
        {(r) => (
          <>
            {r.emergency_reason} · {day(r.expected_leaving_date)} · {r.status} {r.admin_notes}
          </>
        )}
      </Records>
    </>
  );
}

export function Refunds({ review = false }) {
  return (
    <>
      <h3>Refund requests</h3>
      <p>Approval records a decision. A refund is complete only when its status is Processed.</p>
      <Records path={review ? '/payments/admin/refunds' : '/payments/refunds'}>
        {(r, reload) => (
          <>
            <h3>
              {money(r.amount)} · {r.status}
            </h3>
            <p>
              {review && r.full_name + ' · '}
              {r.payment_id} · {day(r.created_at)} · Paid {money(r.paid_amount)}
            </p>
            <p>{r.reason}</p>
            {r.dispatch_state && <p>Provider status · {r.dispatch_state}</p>}
            {review && r.canDispatch && r.status === 'Approved' && (
              <Action
                label={r.dispatch_state ? 'Check or retry sandbox refund' : 'Submit sandbox refund'}
                path={'/payments/admin/refunds/' + r.id + '/dispatch'}
                confirm={'Check or submit a test refund of ' + money(r.amount) + '?'}
                done={reload}
              />
            )}
            {review && r.status === 'Requested' && (
              <Decision
                choices={['Approved', 'Rejected']}
                path={'/payments/admin/refunds/' + r.id + '/review'}
                done={reload}
              />
            )}
          </>
        )}
      </Records>
    </>
  );
}

export function Payments() {
  const [revision, setRevision] = React.useState(0);
  return (
    <>
      <Records path="/payments/my">
        {(p) => (
          <>
            <h3>
              {money(p.amount)} · {p.status}
            </h3>
            {p.payment_purpose} · {day(p.created_at)} · {p.id}
            {p.status === 'Paid' && (
              <Action
                path="/payments/refunds"
                body={{ paymentId: p.id }}
                label="Request refund"
                reset
                done={() => setRevision((n) => n + 1)}
              >
                <Field name="amount" type="number" min="0.01" step="0.01" max={p.amount} />
                <Field name="reason" maxLength={2000} />
              </Action>
            )}
          </>
        )}
      </Records>
      <Refunds key={revision} />
    </>
  );
}

export function Replacements({ admin }) {
  return (
    <>
      <Records
        path={admin ? '/admin/replacements' : '/replacements/my-workflow'}
        header={(_, reload) =>
          !admin && (
            <Action path="/replacements" label="Request replacement" done={reload} reset>
              <Field name="expectedLeavingDate" type="date" />
              <Field name="reason" />
            </Action>
          )
        }
      >
        {(r, reload) => (
          <>
            <h3>
              {r.leaving_user_name} · {r.room_number} · {r.status}
            </h3>
            {r.reason} · {day(r.expected_leaving_date)}
            {admin && r.status === 'Pending' && (
              <Decision
                path={'/replacements/admin/' + r.id + '/review'}
                choices={['Approved', 'Rejected']}
                done={reload}
              />
            )}
            {r.status === 'Matching' && (
              <Records path={'/replacements/' + r.id + '/candidates'}>
                {(c) => (
                  <>
                    {c.fullName} · {c.compatibilityPercentage}%
                    <Action
                      path={'/replacements/' + r.id + '/invite'}
                      body={{
                        candidateUserId: c.userId,
                        compatibilityScore: c.compatibilityPercentage,
                      }}
                      label="Invite"
                      done={reload}
                    />
                  </>
                )}
              </Records>
            )}
            {admin && r.status === 'Awaiting Admin Approval' && (
              <Action
                path={'/replacements/admin/' + r.id + '/finalize'}
                label="Finalize"
                done={reload}
                confirm="Transfer this membership?"
              />
            )}
          </>
        )}
      </Records>
      {!admin && (
        <>
          <h3>Invitations</h3>
          <Records path="/replacements/invitations">
            {(r, reload) => (
              <>
                {r.room_name} · {r.invitation_status}
                {r.invitation_status === 'Invited' && (
                  <Decision
                    path={'/replacements/' + r.replacement_request_id + '/candidate-respond'}
                    choices={['Accepted', 'Rejected']}
                    done={reload}
                  />
                )}
              </>
            )}
          </Records>
        </>
      )}
    </>
  );
}
