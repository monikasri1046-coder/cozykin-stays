import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  BedDouble,
  Calendar,
  FileText,
  Camera,
  X,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getRoomById } from '../../services/roomBookingService';
import {
  ALLOWED_CONDITION_PHOTO_TYPES,
  MAX_CONDITION_PHOTO_BYTES,
  validateCheckInEligibility,
  submitCheckIn,
} from '../../services/checkinService';
import './CheckInManagement.css';

function CheckInManagement({ booking, onBackToBookings, onCheckInCompleted, onGoToMyRoom }) {
  const { user } = useAuth();
  const room = booking ? getRoomById(booking.roomId) : null;
  const eligibility = validateCheckInEligibility(booking);

  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [agreementAcceptedAt, setAgreementAcceptedAt] = useState(null);
  const [conditionPhotos, setConditionPhotos] = useState([]);
  const [photoError, setPhotoError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [completedCheckIn, setCompletedCheckIn] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef(null);

  if (!booking) {
    return (
      <div className="checkin-empty-box">
        <p>No confirmed booking selected for check-in.</p>
        {onBackToBookings && (
          <button type="button" className="btn btn-primary" onClick={onBackToBookings}>
            <ArrowLeft size={16} />
            <span>Back to My Bookings</span>
          </button>
        )}
      </div>
    );
  }

  const handlePhotoUpload = (e) => {
    const files = Array.from(e.target.files || []);
    setPhotoError('');
    if (files.length === 0) return;

    files.forEach((file) => {
      if (!ALLOWED_CONDITION_PHOTO_TYPES.includes(file.type)) {
        setPhotoError('Only JPG, JPEG, PNG, or WEBP room condition photos are allowed.');
        return;
      }
      if (file.size > MAX_CONDITION_PHOTO_BYTES) {
        setPhotoError('Each photo must be 5 MB or less.');
        return;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setConditionPhotos((prev) => [
            ...prev,
            {
              id: `${file.name}-${Date.now()}-${Math.random()}`,
              name: file.name,
              dataUrl: reader.result,
            },
          ]);
        }
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemovePhoto = (photoId) => {
    setConditionPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const handleConfirmCheckIn = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setIsSubmitting(true);
    try {
      const record = await submitCheckIn({
        booking,
        userId: user?.id,
        agreementAccepted,
        agreementAcceptedAt,
        conditionPhotos,
      });
      setCompletedCheckIn(record);
      onCheckInCompleted?.(record);
    } catch (err) {
      setSubmitError(err.message || 'Unable to complete check-in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="checkin-wrap">
      <div className="checkin-topbar">
        <div>
          <span className="section-badge">Module 15 &bull; Check-in Management</span>
          <h2>Room Check-in &amp; Condition Verification</h2>
        </div>
        {onBackToBookings && (
          <button type="button" className="btn btn-outline" onClick={onBackToBookings}>
            <ArrowLeft size={16} />
            <span>Back to My Bookings</span>
          </button>
        )}
      </div>

      {/* Confirmed Booking & Allocation Summary */}
      <div className="checkin-card">
        <div className="checkin-summary-head">
          <div>
            <h3>
              {booking.roomCode} &bull; {booking.roomTitle}
            </h3>
            <p className="checkin-loc">
              <MapPin size={15} />
              <span>{booking.location}</span>
            </p>
          </div>
          <span className="status-pill verified">{booking.bookingStatus}</span>
        </div>

        <div className="checkin-specs-grid">
          <div>
            <span>Booking ID</span>
            <strong>{booking.bookingId}</strong>
          </div>
          <div>
            <span>Allocated Room Number</span>
            <strong>{booking.roomNumber || 'Allocation Pending'}</strong>
          </div>
          <div>
            <span>Allocated Bed</span>
            <strong>{booking.allocatedBed || 'Allocation Pending'}</strong>
          </div>
          <div>
            <span>Approved Joining Date</span>
            <strong>
              {booking.joiningDate}
              {booking.earlyCheckInApproved ? ' (Early Check-in Approved)' : ''}
            </strong>
          </div>
          <div>
            <span>Monthly Rent</span>
            <strong>
              ₹{Number(booking.rentDetails?.monthlyRent || 0).toLocaleString('en-IN')}
            </strong>
          </div>
          <div>
            <span>Advance Deposit</span>
            <strong>
              ₹{Number(booking.depositDetails?.advanceDeposit || 0).toLocaleString('en-IN')}
            </strong>
          </div>
        </div>
      </div>

      {completedCheckIn ? (
        <div className="checkin-success-card" role="status">
          <CheckCircle2 size={40} className="checkin-success-icon" />
          <h3>Check-in Confirmed!</h3>
          <p>
            Check-in ID <code>{completedCheckIn.checkInId}</code> recorded on{' '}
            <strong>{completedCheckIn.checkInDate}</strong> at{' '}
            <strong>{completedCheckIn.checkInTime}</strong> for{' '}
            <strong>
              {completedCheckIn.roomNumber} ({completedCheckIn.allocatedBed})
            </strong>
            .
          </p>
          <div className="checkin-success-actions">
            {onGoToMyRoom && (
              <button type="button" className="btn btn-primary" onClick={onGoToMyRoom}>
                <BedDouble size={17} />
                <span>View in My Room</span>
              </button>
            )}
            {onBackToBookings && (
              <button type="button" className="btn btn-outline" onClick={onBackToBookings}>
                Back to My Bookings
              </button>
            )}
          </div>
        </div>
      ) : (
        <form className="checkin-form" onSubmit={handleConfirmCheckIn}>
          {!eligibility.eligible && (
            <div className="room-booking-error" role="alert">
              <AlertCircle size={18} />
              <span>{eligibility.reason}</span>
            </div>
          )}

          {submitError && (
            <div className="room-booking-error" role="alert">
              <AlertCircle size={18} />
              <span>{submitError}</span>
            </div>
          )}

          {/* Check-in Date Info */}
          <div className="checkin-card">
            <h3>
              <Calendar size={17} />
              <span>1. Check-in Date Validation</span>
            </h3>
            <p className="checkin-note">
              Approved Joining Date: <strong>{booking.joiningDate}</strong> &bull; Today&apos;s
              Date: <strong>{new Date().toLocaleDateString('en-CA')}</strong>. Check-in is permitted
              on or after the approved joining date (or earlier if approved by an admin).
            </p>
          </div>

          {/* Agreement */}
          <div className="checkin-card">
            <h3>
              <FileText size={17} />
              <span>2. Check-in &amp; Room Allocation Agreement</span>
            </h3>
            <div className="agreement-box">
              <p>
                I confirm my check-in to <strong>{booking.roomNumber}</strong> (
                <strong>{booking.allocatedBed}</strong>) under Booking{' '}
                <code>{booking.bookingId}</code> starting <strong>{booking.joiningDate}</strong>.
              </p>
              {room?.houseRules?.length > 0 && (
                <ul>
                  {room.houseRules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              )}
              <p className="agreement-disclaimer">
                Room condition photos uploaded below will be stored as the baseline condition record
                for deposit settlement at move-out.
              </p>
            </div>
            <label className="agreement-check-label">
              <input
                type="checkbox"
                checked={agreementAccepted}
                onChange={(e) => {
                  setAgreementAccepted(e.target.checked);
                  setAgreementAcceptedAt(e.target.checked ? new Date().toISOString() : null);
                }}
              />
              <span>I have reviewed and accept the Check-in Agreement and room allocation.</span>
            </label>
          </div>

          {/* Upload Room Condition Photos */}
          <div className="checkin-card">
            <h3>
              <Camera size={17} />
              <span>3. Upload Room Condition Photos *</span>
            </h3>
            <p className="checkin-note" style={{ marginBottom: 12 }}>
              Upload one or more photos showing the room&apos;s condition at check-in (JPG, JPEG,
              PNG, WEBP • Max 5 MB each).
            </p>

            <input
              ref={fileInputRef}
              id="checkin-photos-input"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              style={{ display: 'none' }}
              onChange={handlePhotoUpload}
            />
            <button
              type="button"
              className="btn btn-navy"
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera size={16} />
              <span>Add Room Condition Photos</span>
            </button>

            {photoError && (
              <p className="pref-field-error" style={{ marginTop: 8 }}>
                {photoError}
              </p>
            )}

            {conditionPhotos.length > 0 && (
              <div className="checkin-photos-grid">
                {conditionPhotos.map((photo) => (
                  <div key={photo.id} className="checkin-photo-item">
                    <img src={photo.dataUrl} alt={photo.name} />
                    <button
                      type="button"
                      className="checkin-photo-remove"
                      aria-label={`Remove ${photo.name}`}
                      onClick={() => handleRemovePhoto(photo.id)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary checkin-confirm-btn"
            disabled={
              !eligibility.eligible ||
              !agreementAccepted ||
              conditionPhotos.length === 0 ||
              isSubmitting
            }
          >
            <ShieldCheck size={18} />
            <span>{isSubmitting ? 'Confirming Check-In...' : 'Confirm Check-In'}</span>
          </button>
        </form>
      )}
    </div>
  );
}

export default CheckInManagement;
