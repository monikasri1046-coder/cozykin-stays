import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  FileText,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  MapPin,
  BedDouble,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getRoomById,
  checkRoomAvailability,
  submitBookingRequest,
} from '../../services/roomBookingService';
import './BookingManagement.css';

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function BookingManagement({ roomId, onBackToRooms, onBookingSubmitted, onViewMyBookings }) {
  const { user } = useAuth();
  const todayStr = useMemo(() => getTodayStr(), []);

  const [room, setRoom] = useState(() => getRoomById(roomId));
  const [availability, setAvailability] = useState(null);

  const [joiningDate, setJoiningDate] = useState('');
  const [stayDurationMonths, setStayDurationMonths] = useState('6');
  const [bedsRequested, setBedsRequested] = useState(1);
  const [notes, setNotes] = useState('');
  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [agreementAcceptedAt, setAgreementAcceptedAt] = useState(null);

  const [submittedBooking, setSubmittedBooking] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const freshRoom = getRoomById(roomId);
    setRoom(freshRoom);
    setSubmittedBooking(null);
    setErrorMsg('');
    setAgreementAccepted(false);
    setAgreementAcceptedAt(null);
    if (freshRoom) {
      checkRoomAvailability(freshRoom.id)
        .then(setAvailability)
        .catch(() => setAvailability(null));
    }
  }, [roomId]);

  if (!room) {
    return (
      <div className="booking-empty-box">
        <p>No room selected. Please select an available room from Module 13 first.</p>
        {onBackToRooms && (
          <button type="button" className="btn btn-primary" onClick={onBackToRooms}>
            <ArrowLeft size={16} />
            <span>Back to Room Search</span>
          </button>
        )}
      </div>
    );
  }

  const durationNum = Number(stayDurationMonths) || 1;
  const estimatedTotalRent = Number(room.rent) * durationNum;
  const isRoomAvailable = availability
    ? availability.status === 'Available'
    : room.availableBeds > 0;

  const handleAgreementToggle = (checked) => {
    setAgreementAccepted(checked);
    setAgreementAcceptedAt(checked ? new Date().toISOString() : null);
  };

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    setIsSubmitting(true);
    try {
      const latestAvail = await checkRoomAvailability(room.id);
      setAvailability(latestAvail);
      if (latestAvail.status !== 'Available' || latestAvail.availableBeds < bedsRequested) {
        throw new Error(
          latestAvail.message || 'Room is no longer available for the requested beds.'
        );
      }

      const created = await submitBookingRequest({
        userId: user?.id,
        userName: user?.name,
        roomId: room.id,
        joiningDate,
        stayDurationMonths: durationNum,
        bedsRequested: Number(bedsRequested),
        agreementAccepted,
        agreementAcceptedAt,
        notes,
      });

      setSubmittedBooking(created);
      onBookingSubmitted?.(created);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to submit booking request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="booking-mgmt-wrap">
      <div className="booking-mgmt-topbar">
        <div>
          <span className="section-badge">Module 14 &bull; Booking Management</span>
          <h2>Complete Your Room Booking</h2>
        </div>
        {onBackToRooms && (
          <button type="button" className="btn btn-outline" onClick={onBackToRooms}>
            <ArrowLeft size={16} />
            <span>Change Room (Back to Search)</span>
          </button>
        )}
      </div>

      {/* Selected Room Details from Module 13 */}
      <div className="booking-room-summary-card">
        <div className="booking-room-head">
          <div>
            <h3>
              {room.roomCode} &bull; {room.title}
            </h3>
            <p className="booking-room-loc">
              <MapPin size={15} />
              <span>{room.location}</span>
            </p>
          </div>
          <span className={`room-beds-pill ${isRoomAvailable ? 'available' : 'full'}`}>
            <BedDouble size={14} />
            {isRoomAvailable
              ? `${room.availableBeds}/${room.capacity} Beds Available`
              : 'Unavailable'}
          </span>
        </div>

        <div className="booking-specs-grid">
          <div>
            <span>Monthly Rent</span>
            <strong>₹{room.rent.toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <span>Advance Deposit</span>
            <strong>₹{room.deposit.toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <span>Electricity Charges</span>
            <strong>{room.electricityCharges}</strong>
          </div>
          <div>
            <span>Water Charges</span>
            <strong>{room.waterCharges}</strong>
          </div>
          <div>
            <span>Internet Charges</span>
            <strong>{room.internetCharges}</strong>
          </div>
          <div>
            <span>Capacity &amp; Open Beds</span>
            <strong>
              {room.capacity} Total / {room.availableBeds} Open
            </strong>
          </div>
        </div>
      </div>

      {submittedBooking ? (
        <div className="booking-submitted-card" role="status">
          <CheckCircle2 size={38} className="submitted-icon" />
          <h3>Booking Request Submitted!</h3>
          <p>
            Booking ID <code>{submittedBooking.bookingId}</code> has been created with status{' '}
            <strong>{submittedBooking.bookingStatus}</strong>. Your booking will be marked confirmed
            only after Admin Approval and Final Room Availability Verification.
          </p>
          <div className="booking-submitted-actions">
            {onViewMyBookings && (
              <button type="button" className="btn btn-primary" onClick={onViewMyBookings}>
                View in My Bookings
              </button>
            )}
            {onBackToRooms && (
              <button type="button" className="btn btn-outline" onClick={onBackToRooms}>
                Back to Room Search
              </button>
            )}
          </div>
        </div>
      ) : (
        <form className="booking-steps-form" onSubmit={handleConfirmBooking}>
          {errorMsg && (
            <div className="room-booking-error" role="alert">
              <AlertCircle size={17} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Joining Date & Stay Duration */}
          <div className="booking-section-card">
            <h3>
              <Calendar size={17} />
              <span>1. Joining Date &amp; Stay Duration</span>
            </h3>
            <div className="booking-inputs-grid">
              <div className="form-group">
                <label htmlFor="bm-joining-date">Expected Joining Date *</label>
                <input
                  id="bm-joining-date"
                  type="date"
                  min={todayStr}
                  required
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label htmlFor="bm-duration">Stay Duration *</label>
                <select
                  id="bm-duration"
                  value={stayDurationMonths}
                  onChange={(e) => setStayDurationMonths(e.target.value)}
                >
                  <option value="1">1 Month</option>
                  <option value="3">3 Months</option>
                  <option value="6">6 Months</option>
                  <option value="11">11 Months</option>
                  <option value="12">12 Months</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="bm-beds">Beds Required *</label>
                <select
                  id="bm-beds"
                  value={bedsRequested}
                  onChange={(e) => setBedsRequested(Number(e.target.value))}
                >
                  {Array.from({ length: Math.max(1, room.availableBeds) }, (_, i) => i + 1).map(
                    (n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Bed' : 'Beds'}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="bm-notes">Optional Notes</label>
                <input
                  id="bm-notes"
                  type="text"
                  placeholder="e.g. Moving in with confirmed roommate"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Rent & Deposit Summary */}
          <div className="booking-two-col">
            <div className="booking-section-card">
              <h3>
                <Clock size={17} />
                <span>2. Rent Details</span>
              </h3>
              <ul className="booking-summary-list">
                <li>
                  <span>Monthly Rent (Confirmed)</span>
                  <strong>₹{room.rent.toLocaleString('en-IN')}</strong>
                </li>
                <li>
                  <span>Selected Stay Duration</span>
                  <strong>
                    {durationNum} {durationNum === 1 ? 'Month' : 'Months'}
                  </strong>
                </li>
                <li>
                  <span>Estimated Total Rent</span>
                  <strong>₹{estimatedTotalRent.toLocaleString('en-IN')}</strong>
                </li>
                <li>
                  <span>Electricity (Estimated)</span>
                  <strong>{room.electricityCharges}</strong>
                </li>
                <li>
                  <span>Water Charges</span>
                  <strong>{room.waterCharges}</strong>
                </li>
                <li>
                  <span>Internet Charges</span>
                  <strong>{room.internetCharges}</strong>
                </li>
              </ul>
            </div>

            <div className="booking-section-card">
              <h3>
                <ShieldCheck size={17} />
                <span>3. Deposit Details</span>
              </h3>
              <ul className="booking-summary-list">
                <li>
                  <span>Advance Deposit</span>
                  <strong>₹{room.deposit.toLocaleString('en-IN')}</strong>
                </li>
                <li>
                  <span>Deposit Payment Status</span>
                  <strong>Pending Admin Approval</strong>
                </li>
              </ul>
              <p className="deposit-conditions-note">
                <strong>Conditions:</strong> Advance deposit is collected only after Admin Approval
                and Final Availability Verification. Refundable at move-out subject to 30-day notice
                and room inspection.
              </p>
            </div>
          </div>

          {/* Review Agreement */}
          <div className="booking-section-card">
            <h3>
              <FileText size={17} />
              <span>4. Room Booking Agreement</span>
            </h3>
            <div className="agreement-box">
              <p>
                This booking request for{' '}
                <strong>
                  {room.roomCode} ({room.title})
                </strong>{' '}
                at <strong>{room.location}</strong> covers a stay duration of{' '}
                <strong>{durationNum} month(s)</strong> starting{' '}
                <strong>{joiningDate || '[Select Joining Date]'}</strong> at{' '}
                <strong>₹{room.rent.toLocaleString('en-IN')}/month</strong> with an advance deposit
                of <strong>₹{room.deposit.toLocaleString('en-IN')}</strong>.
              </p>
              {room.houseRules?.length > 0 && (
                <ul>
                  {room.houseRules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              )}
              <p className="agreement-disclaimer">
                Submitting this request sets the initial status to{' '}
                <strong>Pending Admin Approval</strong>. Final confirmation requires both Admin
                Approval and live Room Availability Verification.
              </p>
            </div>

            <label className="agreement-check-label">
              <input
                type="checkbox"
                checked={agreementAccepted}
                onChange={(e) => handleAgreementToggle(e.target.checked)}
              />
              <span>I have reviewed and accept the Room Booking Agreement and house rules.</span>
            </label>
          </div>

          <button
            type="submit"
            className="btn btn-primary booking-confirm-btn"
            disabled={!isRoomAvailable || !joiningDate || !agreementAccepted || isSubmitting}
          >
            <ShieldCheck size={18} />
            <span>{isSubmitting ? 'Submitting Request...' : 'Confirm Booking'}</span>
          </button>
        </form>
      )}
    </div>
  );
}

export default BookingManagement;
