import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Action, Field, Records, money, media, useResource } from './shared';

function RoomForm({ room, done }) {
  return (
    <Action
      label={room ? 'Save changes' : 'Create room'}
      done={done}
      reset={!room}
      body={(values) =>
        room
          ? Object.fromEntries(
              Object.entries(values).filter(([key, value]) => {
                const current = room[key.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())];
                return key === 'acAvailable'
                  ? value !== Boolean(current)
                  : value !== (current ?? '');
              })
            )
          : {
              ...values,
              amenities: [
                ...new Set(
                  values.amenities
                    .split(',')
                    .map((a) => a.trim())
                    .filter(Boolean)
                ),
              ],
            }
      }
      path={room ? '/rooms/' + room.id : '/rooms'}
      method={room ? 'PUT' : 'POST'}
    >
      {!room && (
        <>
          <Field name="roomNumber" />
          <Field name="roomType" />
          <Field name="address" />
          <Field name="totalBeds" type="number" min="1" />
          <Field name="amenities" label="Amenities (comma separated)" required={false} />
        </>
      )}
      <Field
        name="acAvailable"
        type="checkbox"
        defaultChecked={Boolean(room?.ac_available)}
        label="Air conditioning"
        required={false}
      />
      <Field name="roomName" value={room?.room_name} />
      <Field name="location" value={room?.location} />
      <Field name="monthlyRent" value={room?.monthly_rent} type="number" min="0.01" step="0.01" />
      <Field
        name="securityDeposit"
        value={room?.security_deposit}
        type="number"
        min="0"
        step="0.01"
      />
      <Field name="description" value={room?.description} required={false} />
      {room && (
        <>
          <Field
            name="availableBeds"
            value={room.available_beds}
            type="number"
            min="0"
            max={room.total_beds}
          />
          <Field
            name="availabilityStatus"
            value={room.availability_status}
            options={['Available', 'Maintenance', 'Fully Occupied']}
          />
        </>
      )}
    </Action>
  );
}

function Details({ id, refresh }) {
  const { user } = useAuth();
  const { pending, data: room } = useResource('/rooms/' + id);
  const availability = useResource('/rooms/' + id + '/availability');
  const verification = useResource(user?.role === 'user' ? '/verification/status' : null);
  const [booked, setBooked] = useState(false);
  if (pending) return pending;
  return (
    <>
      <p>{room.address}</p>
      <p>{room.description}</p>
      <p>{room.amenities.join(' · ')}</p>
      <p>{room.house_rules}</p>
      {room.images.map((image) => (
        <img key={image.id} src={media(image.image_url)} alt={room.room_name} />
      ))}
      <h4>Resident reviews</h4>
      <Records path={'/reviews/room/' + id} empty="No approved reviews yet.">
        {(review) => (
          <>
            <p>
              {review.overall_rating}/5 · {review.written_feedback}
            </p>
            {user && (
              <Action path={'/reviews/' + review.id + '/report'} label="Report review">
                <Field name="reason" />
              </Action>
            )}
          </>
        )}
      </Records>
      {availability.pending ||
        (!availability.data.isAvailable ? (
          <p>Unavailable</p>
        ) : booked ? (
          <Link to="/user-dashboard?tab=Bookings">View booking request</Link>
        ) : !user ? (
          <Link to="/login">Sign in to book</Link>
        ) : user.role !== 'user' ? null : (
          verification.pending ||
          (verification.data.status !== 'Verified' ? (
            <Link to="/user-dashboard?tab=Verification">Verify your identity to book</Link>
          ) : (
            <Action
              path="/bookings"
              label="Request booking"
              body={{ roomId: id }}
              done={() => {
                setBooked(true);
                refresh();
              }}
            >
              <Field
                name="joiningDate"
                type="date"
                min={new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format()}
              />
              <Field name="stayDurationMonths" type="number" min="1" />
              <Field
                name="agreementAccepted"
                type="checkbox"
                label="I accept the room rules and charges"
              />
            </Action>
          ))
        ))}
    </>
  );
}

export default function Rooms({ initialLocation = '', manage = false }) {
  const [filters, setFilters] = useState(
    new URLSearchParams(initialLocation ? { location: initialLocation } : {}).toString()
  );
  const [open, setOpen] = useState(null);
  const { pending, data, reload } = useResource(
    (useAuth().user?.role === 'user' ? '/rooms/eligible?' : '/rooms?') + filters
  );
  return (
    <section id={manage ? undefined : 'find-room'} className="live container">
      <h2>{manage ? 'Room inventory' : 'Find a room'}</h2>
      {!manage && (
        <p>Shared rooms require the same gender. Set yours in Profile before booking.</p>
      )}{' '}
      {manage && (
        <details>
          <summary>Add a room</summary>
          <RoomForm
            done={() => {
              setFilters('');
              reload();
            }}
          />
        </details>
      )}
      <form
        className="live-action"
        onSubmit={(e) => {
          e.preventDefault();
          const params = new URLSearchParams();
          for (const [key, value] of new FormData(e.currentTarget))
            if (value.trim()) params.set(key, value.trim());
          setFilters(params.toString());
          setOpen(null);
        }}
      >
        <Field name="location" value={initialLocation} required={false} />
        <Field name="minRent" type="number" min="0" step="0.01" required={false} />
        <Field name="maxRent" type="number" min="0" step="0.01" required={false} />
        <label>
          Air conditioning
          <select name="acAvailable" defaultValue="">
            <option value="">Any</option>
            <option value="true">With AC</option>
            <option value="false">Without AC</option>
          </select>
        </label>
        <Field name="roomType" required={false} />
        <Field name="onlyAvailable" type="checkbox" value="true" required={false} />
        <button>Search</button>
        <button
          type="reset"
          className="secondary"
          onClick={() =>
            setFilters(
              new URLSearchParams(initialLocation ? { location: initialLocation } : {}).toString()
            )
          }
        >
          Reset
        </button>
      </form>
      {pending || (
        <>
          <p>{data.length} listings</p>
          <div className="live-grid">
            {data.map((room) => (
              <article key={room.id}>
                {media(room.primary_image) ? (
                  <img src={media(room.primary_image)} alt={room.room_name} />
                ) : (
                  <div className="room-placeholder">
                    <BedDouble size={36} />
                    {room.room_type}
                  </div>
                )}
                <small>
                  {room.room_number} · {room.room_type} · {room.ac_available ? 'AC' : 'Non-AC'} ·{' '}
                  {room.availability_status}
                </small>
                <h3>{room.room_name}</h3>
                <p>
                  <MapPin size={15} /> {room.location}
                </p>
                <strong>{money(room.monthly_rent)} / month</strong>
                <p>
                  {money(room.security_deposit)} deposit · {room.available_beds} of{' '}
                  {room.total_beds} beds open
                </p>
                <button onClick={() => setOpen(open === room.id ? null : room.id)}>
                  {open === room.id ? 'Close' : manage ? 'Manage room' : 'Details and booking'}
                </button>
                {open === room.id &&
                  (manage ? (
                    <>
                      <RoomForm
                        room={room}
                        done={() => {
                          setOpen(null);
                          reload();
                        }}
                      />
                      <Action
                        path={'/rooms/' + room.id + '/images'}
                        multipart
                        label="Upload images"
                        done={reload}
                        reset
                      >
                        <Field name="images" type="file" multiple accept="image/*" />
                      </Action>
                      <Action
                        path={'/rooms/' + room.id}
                        method="DELETE"
                        label="Deactivate"
                        done={reload}
                        confirm="Remove this room from listings?"
                      />
                    </>
                  ) : (
                    <Details id={room.id} refresh={reload} />
                  ))}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
