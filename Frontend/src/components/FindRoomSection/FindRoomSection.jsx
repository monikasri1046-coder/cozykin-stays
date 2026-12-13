import { isApiEnabled } from '../../services/apiClient';
import LiveSection from '../../live/Rooms';
import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Search,
  CheckCircle2,
  Clock,
  X,
  ShieldAlert,
  BedDouble,
  CalendarCheck,
  AlertCircle,
} from 'lucide-react';
import {
  getRoomsInventory,
  checkRoomAvailability,
} from '../../services/roomBookingService';
import { getAccommodationRatings } from '../../services/reviewService';
import BookingManagement from '../BookingManagement/BookingManagement';
import './FindRoomSection.css';

function FindRoomSection({ initialLocation = '', embedded = false, onSelectRoom }) {
  const [rooms, setRooms] = useState(() => getRoomsInventory());
  const [inlineBookingRoomId, setInlineBookingRoomId] = useState(null);

  const [locationFilter, setLocationFilter] = useState(initialLocation);
  const [minBudget, setMinBudget] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [roomType, setRoomType] = useState('All');
  const [furnishing, setFurnishing] = useState('All');
  const [appliedFilters, setAppliedFilters] = useState({
    location: initialLocation,
    minBudget: '',
    maxBudget: '',
    roomType: 'All',
    furnishing: 'All',
  });

  const [selectedRoom, setSelectedRoom] = useState(null);
  const [availabilityMap, setAvailabilityMap] = useState({});

  useEffect(() => {
    setLocationFilter(initialLocation);
    setAppliedFilters((prev) => ({ ...prev, location: initialLocation }));
  }, [initialLocation]);

  const handleSearchRooms = (e) => {
    e.preventDefault();
    setAppliedFilters({
      location: locationFilter,
      minBudget,
      maxBudget,
      roomType,
      furnishing,
    });
  };

  const handleReset = () => {
    setLocationFilter('');
    setMinBudget('');
    setMaxBudget('');
    setRoomType('All');
    setFurnishing('All');
    setAppliedFilters({
      location: '',
      minBudget: '',
      maxBudget: '',
      roomType: 'All',
      furnishing: 'All',
    });
  };

  const filteredRooms = rooms.filter((room) => {
    const matchesLocation =
      !appliedFilters.location.trim() ||
      room.location.toLowerCase().includes(appliedFilters.location.toLowerCase()) ||
      room.city.toLowerCase().includes(appliedFilters.location.toLowerCase()) ||
      room.nearLandmark.toLowerCase().includes(appliedFilters.location.toLowerCase());

    const min = appliedFilters.minBudget ? Number(appliedFilters.minBudget) : 0;
    const max = appliedFilters.maxBudget ? Number(appliedFilters.maxBudget) : Infinity;
    const matchesBudget = room.rent >= min && room.rent <= max;

    const matchesType =
      appliedFilters.roomType === 'All' ||
      room.type === appliedFilters.roomType ||
      room.apartmentSize === appliedFilters.roomType;

    const matchesFurnishing =
      appliedFilters.furnishing === 'All' ||
      room.furnishing === appliedFilters.furnishing;

    return matchesLocation && matchesBudget && matchesType && matchesFurnishing;
  });

  const handleCheckAvailability = async (roomId) => {
    try {
      const result = await checkRoomAvailability(roomId);
      setAvailabilityMap((prev) => ({ ...prev, [roomId]: result }));
    } catch (err) {
      setAvailabilityMap((prev) => ({
        ...prev,
        [roomId]: { status: 'Unavailable', message: err.message },
      }));
    }
  };

  const openModal = async (room) => {
    setSelectedRoom(room);
    await handleCheckAvailability(room.id);
  };

  const handleSelectRoomForBooking = (roomId) => {
    setSelectedRoom(null);
    if (onSelectRoom) {
      onSelectRoom(roomId);
    } else {
      setInlineBookingRoomId(roomId);
    }
  };

  if (inlineBookingRoomId) {
    return (
      <section className={embedded ? 'room-search-embedded' : 'section section-alt'}>
        <div className={embedded ? '' : 'container'}>
          <BookingManagement
            roomId={inlineBookingRoomId}
            onBackToRooms={() => {
              setInlineBookingRoomId(null);
              setRooms(getRoomsInventory());
            }}
          />
        </div>
      </section>
    );
  }

  const content = (
    <>
      {!embedded && (
        <div className="section-header">
          <span className="section-badge">Browse Spaces</span>
          <h2 className="section-title">Find Your Ideal Accommodation</h2>
          <p className="section-subtitle">
            Explore comfortable and affordable accommodation options that match
            your budget, preferred location, and lifestyle.
          </p>
        </div>
      )}

      {/* Filter Bar */}
      <form className="room-filter-card" onSubmit={handleSearchRooms}>
        <div className="filter-grid">
          <div className="filter-field">
            <label htmlFor="room-location">Location</label>
            <input
              id="room-location"
              type="text"
              placeholder="City, area, or landmark"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
            />
          </div>

          <div className="filter-field">
            <label htmlFor="min-budget">Min Budget (₹/mo)</label>
            <input
              id="min-budget"
              type="number"
              min="0"
              placeholder="e.g. 5000"
              value={minBudget}
              onChange={(e) => setMinBudget(e.target.value)}
            />
          </div>

          <div className="filter-field">
            <label htmlFor="max-budget">Max Budget (₹/mo)</label>
            <input
              id="max-budget"
              type="number"
              min="0"
              placeholder="e.g. 25000"
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
            />
          </div>

          <div className="filter-field">
            <label htmlFor="room-type">Accommodation Type</label>
            <select
              id="room-type"
              value={roomType}
              onChange={(e) => setRoomType(e.target.value)}
            >
              <option value="All">All Types</option>
              <option value="Single Room">Single Room</option>
              <option value="Shared Room">Shared Room</option>
              <option value="1BHK">1BHK Apartment</option>
              <option value="2BHK">2BHK Apartment</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="furnishing-type">Furnishing</label>
            <select
              id="furnishing-type"
              value={furnishing}
              onChange={(e) => setFurnishing(e.target.value)}
            >
              <option value="All">Any Furnishing</option>
              <option value="Furnished">Furnished</option>
              <option value="Unfurnished">Unfurnished</option>
            </select>
          </div>
        </div>

        <div className="filter-actions">
          <button type="submit" className="btn btn-primary">
            <Search size={18} />
            Search Rooms
          </button>
          <button type="button" className="btn btn-outline" onClick={handleReset}>
            Reset
          </button>
        </div>
      </form>

      {/* Results Count */}
      <p className="results-summary">
        Showing <strong>{filteredRooms.length}</strong> accommodation{' '}
        {filteredRooms.length === 1 ? 'option' : 'options'}
      </p>

      {/* Room Cards Grid */}
      {filteredRooms.length === 0 ? (
        <div className="empty-state">
          <p>No accommodations match your current filters. Try adjusting your budget or location.</p>
        </div>
      ) : (
        <div className="rooms-grid">
          {filteredRooms.map((room) => {
            const availInfo = availabilityMap[room.id];
            const hasBeds = room.availableBeds > 0;
            return (
              <article className="room-card" key={room.id}>
                <div className="room-image-wrap">
                  <img src={room.image} alt={room.title} loading="lazy" />
                  <span className="room-type-badge">
                    {room.roomCode} &bull; {room.type}
                  </span>
                  <span
                    className={`verify-badge ${
                      room.verifiedStatus === 'Listing Verified' ? 'verified' : 'pending'
                    }`}
                  >
                    {room.verifiedStatus === 'Listing Verified' ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <Clock size={14} />
                    )}
                    {room.verifiedStatus}
                  </span>
                </div>

                <div className="room-card-body">
                  <div className="room-price-row">
                    <span className="room-rent">
                      ₹{room.rent.toLocaleString('en-IN')}
                      <small>/month</small>
                    </span>
                    <span className={`room-beds-pill ${hasBeds ? 'available' : 'full'}`}>
                      <BedDouble size={13} />
                      {hasBeds
                        ? `${room.availableBeds}/${room.capacity} Beds Open`
                        : 'Fully Occupied'}
                    </span>
                  </div>

                  <h3 className="room-title">{room.title}</h3>

                  <p className="room-location">
                    <MapPin size={15} />
                    {room.location}
                  </p>

                  <p className="room-sharing">
                    <strong>Deposit:</strong> ₹{room.deposit.toLocaleString('en-IN')} &bull;{' '}
                    <strong>Availability:</strong> {room.expectedAvailability}
                  </p>

                  <div className="room-facilities">
                    {room.facilities.slice(0, 3).map((facility) => (
                      <span className="facility-tag" key={facility}>
                        {facility}
                      </span>
                    ))}
                    {room.facilities.length > 3 && (
                      <span className="facility-tag more">
                        +{room.facilities.length - 3} more
                      </span>
                    )}
                  </div>

                  {availInfo && (
                    <p
                      className={`room-avail-inline ${
                        availInfo.status === 'Available' ? 'ok' : 'full'
                      }`}
                    >
                      {availInfo.message}
                    </p>
                  )}

                  <div className="room-card-actions-grid">
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => openModal(room)}
                    >
                      View Room
                    </button>
                    <button
                      type="button"
                      className="btn btn-navy"
                      onClick={() => handleCheckAvailability(room.id)}
                    >
                      Check Availability
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary room-book-full-btn"
                      disabled={!hasBeds}
                      onClick={() => handleSelectRoomForBooking(room.id)}
                    >
                      <CalendarCheck size={15} />
                      <span>{hasBeds ? 'Select Room' : 'Unavailable'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Room Details & Booking Modal */}
      {selectedRoom && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedRoom(null)}
        >
          <div className="modal-card room-detail-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              aria-label="Close details"
              onClick={() => setSelectedRoom(null)}
            >
              <X size={20} />
            </button>

            <div className="modal-photos-strip">
              {(selectedRoom.photos || [selectedRoom.image]).map((photoUrl, idx) => (
                <img
                  key={idx}
                  src={photoUrl}
                  alt={`${selectedRoom.title} ${idx + 1}`}
                  className="modal-hero-img"
                />
              ))}
            </div>

            <div className="modal-body">
              <div className="modal-badges">
                <span className="facility-tag">ID: {selectedRoom.roomCode}</span>
                <span className="facility-tag">{selectedRoom.type}</span>
                <span className="facility-tag">{selectedRoom.furnishing}</span>
                <span className="facility-tag">{selectedRoom.verifiedStatus}</span>
              </div>

              <h3>{selectedRoom.title}</h3>
              <p className="modal-location">
                <MapPin size={16} />
                {selectedRoom.location} &bull; Near {selectedRoom.nearLandmark}
              </p>

              <p className="modal-rent">
                ₹{selectedRoom.rent.toLocaleString('en-IN')} / month{' '}
                <span>({selectedRoom.sharingOption})</span>
              </p>

              <p className="modal-desc">{selectedRoom.description}</p>

              {/* Complete Charges & Capacity Breakdown */}
              <div className="room-specs-grid">
                <div>
                  <span>Advance Deposit</span>
                  <strong>₹{selectedRoom.deposit.toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span>Electricity Charges</span>
                  <strong>{selectedRoom.electricityCharges}</strong>
                </div>
                <div>
                  <span>Water Charges</span>
                  <strong>{selectedRoom.waterCharges}</strong>
                </div>
                <div>
                  <span>Internet Charges</span>
                  <strong>{selectedRoom.internetCharges}</strong>
                </div>
                <div>
                  <span>Room Capacity</span>
                  <strong>{selectedRoom.capacity} Beds</strong>
                </div>
                <div>
                  <span>Available Beds</span>
                  <strong>{selectedRoom.availableBeds} Open</strong>
                </div>
                <div>
                  <span>Expected Availability</span>
                  <strong>{selectedRoom.expectedAvailability}</strong>
                </div>
                <div>
                  <span>Current Occupants</span>
                  <strong>
                    {selectedRoom.currentOccupants?.length
                      ? selectedRoom.currentOccupants.join(', ')
                      : 'None (Vacant)'}
                  </strong>
                </div>
              </div>

              <div className="modal-facilities">
                <h4>Facilities</h4>
                <div className="room-facilities">
                  {selectedRoom.facilities.map((fac) => (
                    <span className="facility-tag" key={fac}>
                      {fac}
                    </span>
                  ))}
                </div>
              </div>

              {selectedRoom.houseRules?.length > 0 && (
                <div className="modal-facilities">
                  <h4>House Rules</h4>
                  <ul className="house-rules-list">
                    {selectedRoom.houseRules.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedRoom.verifiedStatus !== 'Listing Verified' && (
                <div className="modal-safety-note">
                  <ShieldAlert size={17} />
                  <span>
                    Verification is still pending for this listing. Always inspect the property
                    before making payments.
                  </span>
                </div>
              )}

              {/* Live Availability Check */}
              {availabilityMap[selectedRoom.id] && (
                <div
                  className={`room-avail-banner ${
                    availabilityMap[selectedRoom.id].status === 'Available' ? 'ok' : 'full'
                  }`}
                >
                  {availabilityMap[selectedRoom.id].status === 'Available' ? (
                    <CheckCircle2 size={17} />
                  ) : (
                    <AlertCircle size={17} />
                  )}
                  <span>{availabilityMap[selectedRoom.id].message}</span>
                </div>
              )}

              {/* Approved Accommodation Reviews & Average Ratings (Module 22) */}
              {(() => {
                const ratingInfo = getAccommodationRatings(selectedRoom.roomCode);
                if (ratingInfo.count === 0) return null;
                return (
                  <div className="modal-facilities" style={{ marginTop: 12 }}>
                    <h4>
                      Verified Stay Ratings ({ratingInfo.overall}/5 from {ratingInfo.count}{' '}
                      {ratingInfo.count === 1 ? 'review' : 'reviews'})
                    </h4>
                    <p style={{ fontSize: '0.84rem', color: 'var(--slate-600)', marginBottom: 8 }}>
                      Cleanliness: {ratingInfo.cleanliness}/5 &bull; Communication:{' '}
                      {ratingInfo.communication}/5 &bull; Responsibility:{' '}
                      {ratingInfo.responsibility}/5
                    </p>
                  </div>
                );
              })()}

              <div className="modal-room-actions">
                <button
                  type="button"
                  className="btn btn-navy"
                  onClick={() => handleCheckAvailability(selectedRoom.id)}
                >
                  Check Availability
                </button>

                {selectedRoom.availableBeds > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleSelectRoomForBooking(selectedRoom.id)}
                  >
                    <CalendarCheck size={17} />
                    <span>Select Room &amp; Proceed to Booking</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div className="room-search-embedded">{content}</div>;
  }

  return (
    <section className="section section-alt" id="find-room">
      <div className="container">{content}</div>
    </section>
  );
}

export default isApiEnabled() ? LiveSection : FindRoomSection;
