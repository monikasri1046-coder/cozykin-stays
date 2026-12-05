import React, { useState, useEffect } from 'react';
import { MapPin, Search, CheckCircle2, Clock, X, ShieldAlert } from 'lucide-react';
import { roomsData } from '../../data/roomsData';
import './FindRoomSection.css';

function FindRoomSection({ initialLocation = '' }) {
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
  const [inquirySent, setInquirySent] = useState(false);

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

  const filteredRooms = roomsData.filter((room) => {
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

  const openModal = (room) => {
    setSelectedRoom(room);
    setInquirySent(false);
  };

  return (
    <section className="section section-alt" id="find-room">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">Browse Spaces</span>
          <h2 className="section-title">Find Your Ideal Accommodation</h2>
          <p className="section-subtitle">
            Explore comfortable and affordable accommodation options that match
            your budget, preferred location, and lifestyle.
          </p>
        </div>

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
            {filteredRooms.map((room) => (
              <article className="room-card" key={room.id}>
                <div className="room-image-wrap">
                  <img src={room.image} alt={room.title} loading="lazy" />
                  <span className="room-type-badge">{room.type}</span>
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
                    <span className="room-furnishing">{room.furnishing}</span>
                  </div>

                  <h3 className="room-title">{room.title}</h3>

                  <p className="room-location">
                    <MapPin size={15} />
                    {room.location}
                  </p>

                  <p className="room-sharing">
                    <strong>Sharing:</strong> {room.sharingOption}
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

                  <button
                    type="button"
                    className="btn btn-navy room-details-btn"
                    onClick={() => openModal(room)}
                  >
                    View Details
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Room Details Modal */}
      {selectedRoom && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedRoom(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              aria-label="Close details"
              onClick={() => setSelectedRoom(null)}
            >
              <X size={20} />
            </button>

            <img
              src={selectedRoom.image}
              alt={selectedRoom.title}
              className="modal-hero-img"
            />

            <div className="modal-body">
              <div className="modal-badges">
                <span className="facility-tag">{selectedRoom.type}</span>
                <span className="facility-tag">{selectedRoom.apartmentSize}</span>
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

              <div className="modal-facilities">
                <h4>Available Facilities</h4>
                <div className="room-facilities">
                  {selectedRoom.facilities.map((fac) => (
                    <span className="facility-tag" key={fac}>
                      {fac}
                    </span>
                  ))}
                </div>
              </div>

              {selectedRoom.verifiedStatus !== 'Listing Verified' && (
                <div className="modal-safety-note">
                  <ShieldAlert size={17} />
                  <span>
                    Verification is still pending for this sample listing. Always
                    inspect the property in person before making payments.
                  </span>
                </div>
              )}

              {inquirySent ? (
                <div className="contact-success">
                  <CheckCircle2 size={18} />
                  <span>Interest sent! The accommodation provider will contact you soon.</span>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => setInquirySent(true)}
                >
                  Send Inquiry
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default FindRoomSection;
