import React from 'react';
import {
  BedDouble,
  MapPin,
  Users,
  Calendar,
  Clock,
  CreditCard,
  ShieldCheck,
  DoorOpen,
  Search,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import { BOOKING_STATUS, getRoomById } from '../../services/roomBookingService';
import {
  getActiveOccupantsForRoom,
  calculateExpectedLeavingDate,
  calculateElapsedStayDuration,
} from '../../services/checkinService';
import './MyRoomDashboard.css';

function MyRoomDashboard({
  user,
  userBookings,
  userCheckIns,
  onGoToFindRooms,
  onGoToMyBookings,
  onStartCheckIn,
  onRequestLeaveRoom,
  onRequestEmergencyLeave,
  onRequestSmartReplacement,
  onRequestCheckOut,
}) {
  const activeCheckIn = userCheckIns.find((c) => c.checkInStatus === 'Checked In') || null;
  const confirmedBooking =
    userBookings.find((b) => b.bookingStatus === BOOKING_STATUS.CONFIRMED) || null;

  // Case 1: Booking confirmed, Check-in pending
  if (!activeCheckIn && confirmedBooking) {
    return (
      <div className="myroom-state-card pending">
        <Clock size={36} />
        <h3>Check-in Pending</h3>
        <p>
          Your booking <code>{confirmedBooking.bookingId}</code> for{' '}
          <strong>
            {confirmedBooking.roomCode} ({confirmedBooking.roomTitle})
          </strong>{' '}
          is confirmed. Complete Module 15 Check-in to activate your My Room Dashboard.
        </p>
        <div className="myroom-state-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onStartCheckIn?.(confirmedBooking)}
          >
            <CheckCircle2 size={17} />
            <span>Proceed to Check-In</span>
          </button>
          <button type="button" className="btn btn-outline" onClick={onGoToMyBookings}>
            View My Bookings
          </button>
        </div>
      </div>
    );
  }

  // Case 2: No confirmed booking or completed check-in
  if (!activeCheckIn) {
    return (
      <div className="myroom-state-card empty">
        <BedDouble size={36} />
        <h3>No Active Room Yet</h3>
        <p>
          You do not have an active checked-in room. Search available rooms, complete booking,
          and finish check-in to unlock your My Room Dashboard.
        </p>
        <button type="button" className="btn btn-primary" onClick={onGoToFindRooms}>
          <Search size={17} />
          <span>Find Rooms</span>
        </button>
      </div>
    );
  }

  // Case 3: Active Check-in Completed -> Full Module 16 My Room Dashboard
  const linkedBooking =
    userBookings.find((b) => b.bookingId === activeCheckIn.bookingId) || null;
  const room = getRoomById(activeCheckIn.roomId);
  const activeOccupants = getActiveOccupantsForRoom(activeCheckIn.roomId);
  const otherRoommates = activeOccupants.filter(
    (occ) => String(occ.userId) !== String(user?.id || activeCheckIn.userId)
  );

  const approvedJoiningDate = linkedBooking?.joiningDate || activeCheckIn.checkInDate;
  const bookedDurationMonths = linkedBooking?.stayDurationMonths || null;
  const expectedLeavingDate = calculateExpectedLeavingDate(
    approvedJoiningDate,
    bookedDurationMonths
  );
  const elapsedStayDuration = calculateElapsedStayDuration(activeCheckIn.checkInDate);

  const monthlyRent = Number(
    linkedBooking?.rentDetails?.monthlyRent || room?.rent || 0
  );
  const advanceDeposit = Number(
    linkedBooking?.depositDetails?.advanceDeposit || room?.deposit || 0
  );
  const paymentStatus = linkedBooking?.depositDetails?.paymentStatus || 'Pending';

  return (
    <div className="myroom-wrap">
      {/* Header Banner */}
      <div className="myroom-hero-card">
        <div className="myroom-hero-top">
          <div>
            <span className="section-badge">Module 16 &bull; Active Accommodation</span>
            <h3>
              {activeCheckIn.roomNumber} &bull; {activeCheckIn.roomTitle}
            </h3>
            <p className="myroom-loc">
              <MapPin size={15} />
              <span>{activeCheckIn.location}</span>
            </p>
          </div>
          <div className="myroom-hero-actions">
            <span className="status-pill verified">Occupied / Checked In</span>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() =>
                onRequestLeaveRoom?.({
                  bookingId: activeCheckIn.bookingId,
                  roomId: activeCheckIn.roomId,
                  roomNumber: activeCheckIn.roomNumber,
                  allocatedBed: activeCheckIn.allocatedBed,
                })
              }
            >
              <DoorOpen size={16} />
              <span>Normal Leave Request</span>
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ borderColor: '#dc2626', color: '#dc2626' }}
              onClick={() =>
                onRequestEmergencyLeave?.({
                  bookingId: activeCheckIn.bookingId,
                  roomId: activeCheckIn.roomId,
                  roomNumber: activeCheckIn.roomNumber,
                  allocatedBed: activeCheckIn.allocatedBed,
                })
              }
            >
              <DoorOpen size={16} />
              <span>Emergency Leave Request</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onRequestSmartReplacement?.()}
            >
              <Users size={16} />
              <span>Request Roommate Replacement</span>
            </button>
            <button
              type="button"
              className="btn btn-navy"
              onClick={() => onRequestCheckOut?.()}
            >
              <DoorOpen size={16} />
              <span>Request Check-out</span>
            </button>
          </div>
        </div>

        {/* Room Photos */}
        {room?.photos?.length > 0 && (
          <div className="myroom-photos-row">
            {room.photos.map((url, idx) => (
              <img key={idx} src={url} alt={`${activeCheckIn.roomTitle} ${idx + 1}`} />
            ))}
          </div>
        )}

        {/* Quick Overview Grid */}
        <div className="myroom-kpi-grid">
          <div className="myroom-kpi">
            <span>Room ID / Number</span>
            <strong>
              {room?.roomCode || activeCheckIn.roomNumber} ({activeCheckIn.roomNumber})
            </strong>
          </div>
          <div className="myroom-kpi">
            <span>Allocated Bed</span>
            <strong>{activeCheckIn.allocatedBed}</strong>
          </div>
          <div className="myroom-kpi">
            <span>Capacity &amp; Occupancy</span>
            <strong>
              {activeOccupants.length} / {room?.capacity || 1} Active Occupants
            </strong>
          </div>
          <div className="myroom-kpi">
            <span>Room Status</span>
            <strong>Active Stay</strong>
          </div>
        </div>
      </div>

      {/* Dates & Stay Duration */}
      <div className="myroom-two-col">
        <div className="myroom-section-card">
          <h4>
            <Calendar size={17} />
            <span>Joining, Leaving &amp; Stay Duration</span>
          </h4>
          <ul className="myroom-list">
            <li>
              <span>Approved Joining Date (Module 14)</span>
              <strong>{approvedJoiningDate}</strong>
            </li>
            <li>
              <span>Actual Check-in Date (Module 15)</span>
              <strong>
                {activeCheckIn.checkInDate} ({activeCheckIn.checkInTime})
              </strong>
            </li>
            <li>
              <span>Expected Leaving Date</span>
              <strong>{expectedLeavingDate}</strong>
            </li>
            <li>
              <span>Booked Stay Duration</span>
              <strong>
                {bookedDurationMonths ? `${bookedDurationMonths} Month(s)` : 'Not Specified'}
              </strong>
            </li>
            <li>
              <span>Total Elapsed Stay Duration</span>
              <strong>{elapsedStayDuration}</strong>
            </li>
          </ul>
        </div>

        {/* Rent, Deposit & Payment Status */}
        <div className="myroom-section-card">
          <h4>
            <CreditCard size={17} />
            <span>Monthly Rent, Deposit &amp; Payment Status</span>
          </h4>
          <ul className="myroom-list">
            <li>
              <span>Monthly Rent</span>
              <strong>₹{monthlyRent.toLocaleString('en-IN')}/mo</strong>
            </li>
            <li>
              <span>Electricity Charges</span>
              <strong>{room?.electricityCharges || 'As per meter'}</strong>
            </li>
            <li>
              <span>Water &amp; Internet</span>
              <strong>
                {room?.waterCharges || 'Included'} &bull; {room?.internetCharges || 'Included'}
              </strong>
            </li>
            <li>
              <span>Advance Deposit</span>
              <strong>₹{advanceDeposit.toLocaleString('en-IN')}</strong>
            </li>
            <li>
              <span>Payment Status</span>
              <span
                className={`status-pill ${
                  paymentStatus === 'Paid'
                    ? 'verified'
                    : paymentStatus === 'Overdue'
                    ? 'reported'
                    : 'pending'
                }`}
              >
                {paymentStatus}
              </span>
            </li>
          </ul>
        </div>
      </div>

      {/* Current Roommates */}
      <div className="myroom-section-card">
        <h4>
          <Users size={17} />
          <span>Current Active Roommates ({activeOccupants.length})</span>
        </h4>
        <div className="myroom-roommates-grid">
          <div className="myroom-occupant-card self">
            <div>
              <strong>{user?.name || 'You'} (You)</strong>
              <p>
                Bed: {activeCheckIn.allocatedBed} &bull; Checked in: {activeCheckIn.checkInDate}
              </p>
            </div>
            <span className="status-pill verified">Checked In</span>
          </div>

          {otherRoommates.map((rm) => (
            <div key={rm.checkInId} className="myroom-occupant-card">
              <div>
                <strong>{rm.userName || 'Active Roommate'}</strong>
                <p>
                  Bed: {rm.allocatedBed} &bull; Joined: {rm.checkInDate}
                </p>
              </div>
              <span className="status-pill verified">{rm.checkInStatus}</span>
            </div>
          ))}
        </div>
        {otherRoommates.length === 0 && (
          <p className="myroom-muted-note">
            No other checked-in roommates in this room yet. Only users who complete Module 15
            check-in appear here.
          </p>
        )}
      </div>

      {/* Facilities & Room Rules */}
      <div className="myroom-two-col">
        <div className="myroom-section-card">
          <h4>
            <ShieldCheck size={17} />
            <span>Room Facilities</span>
          </h4>
          <div className="myroom-tags">
            {(room?.facilities || []).map((f) => (
              <span key={f} className="facility-tag">
                {f}
              </span>
            ))}
          </div>
        </div>

        <div className="myroom-section-card">
          <h4>
            <ClipboardList size={17} />
            <span>Room Rules</span>
          </h4>
          {room?.houseRules?.length ? (
            <ul className="myroom-rules-list">
              {room.houseRules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          ) : (
            <p className="myroom-muted-note">Standard Cozykin Stays community rules apply.</p>
          )}
        </div>
      </div>

      {/* Check-in History */}
      <div className="myroom-section-card">
        <h4>Check-in History (Read-Only)</h4>
        <div className="myroom-history-list">
          {userCheckIns.map((chk) => (
            <div key={chk.checkInId} className="myroom-history-item">
              <div className="myroom-history-head">
                <strong>
                  {chk.checkInId} &bull; Booking {chk.bookingId} &bull; {chk.roomNumber} (
                  {chk.allocatedBed})
                </strong>
                <span className="status-pill verified">{chk.checkInStatus}</span>
              </div>
              <p>
                Checked in on {chk.checkInDate} at {chk.checkInTime} &bull; Agreement:{' '}
                {chk.agreementAccepted ? 'Accepted' : 'Pending'}
              </p>
              {chk.conditionPhotos?.length > 0 && (
                <div className="myroom-cond-photos">
                  {chk.conditionPhotos.map((ph, idx) => (
                    <img key={idx} src={ph.dataUrl} alt={ph.name} />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default MyRoomDashboard;
