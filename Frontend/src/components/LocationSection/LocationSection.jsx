import { useResource, money } from '../../live/shared';
import { isApiEnabled } from '../../services/apiClient';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Search, Navigation } from 'lucide-react';
import { popularLocations } from '../../data/locationsData';
import './LocationSection.css';

function LocationSection() {
  const [cityArea, setCityArea] = useState('');
  const [referencePoint, setReferencePoint] = useState('');
  const navigate = useNavigate();
  const { data, pending } = useResource(isApiEnabled() ? '/rooms' : null);
  const counts = new Map();
  for (const room of data || []) {
    const city = room.location;
    const group = counts.get(city) || { id: city, city, listingsCount: 0, total: 0 };
    group.listingsCount++;
    group.total += room.monthly_rent;
    group.avgRent = money(group.total / group.listingsCount);
    counts.set(city, group);
  }
  const locations = isApiEnabled() ? [...counts.values()] : popularLocations;

  const handleSearch = (e) => {
    e.preventDefault();
    const query = cityArea.trim() || referencePoint.trim();
    if (query) {
      navigate(`/find-room?location=${encodeURIComponent(query)}`);
    } else {
      navigate('/find-room');
    }
  };

  const handleSelectCity = (city) => {
    navigate(`/find-room?location=${encodeURIComponent(city)}`);
  };

  return (
    <section className="section section-alt" id="location">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">Explore Neighborhoods</span>
          <h2 className="section-title">Find Accommodation Near You</h2>
          <p className="section-subtitle">
            Search for rooms and roommates in your preferred city, area, or
            nearby location.
          </p>
        </div>

        <form className="location-search-box" onSubmit={handleSearch}>
          <div className="location-input-group">
            <MapPin size={19} className="input-icon" />
            <input
              type="text"
              placeholder="Search city or area (e.g., Bengaluru, Indiranagar, Pune)"
              value={cityArea}
              onChange={(e) => setCityArea(e.target.value)}
              aria-label="City and area search"
            />
          </div>

          <div className="location-input-group">
            <Navigation size={19} className="input-icon" />
            <input
              type="text"
              placeholder="Preferred workplace, college, or area reference point"
              value={referencePoint}
              onChange={(e) => setReferencePoint(e.target.value)}
              aria-label="Preferred workplace, college, or area reference point"
            />
          </div>

          <button type="submit" className="btn btn-primary location-search-btn">
            <Search size={18} />
            Search
          </button>
        </form>

        <div className="popular-locations-wrap">
          <h3 className="popular-heading">Popular Locations</h3>
          <div className="popular-grid">
            {isApiEnabled() && (pending || (!locations.length && <p>No listings yet.</p>))}
            {locations.map((loc) => (
              <button
                type="button"
                key={loc.id}
                className="popular-card"
                onClick={() => handleSelectCity(loc.city)}
              >
                <div className="popular-card-top">
                  <span className="popular-city">{loc.city}</span>
                  <span className="popular-count">{loc.listingsCount} spaces</span>
                </div>
                <p className="popular-areas">{loc.areas}</p>
                <span className="popular-rent">Avg: {loc.avgRent}/mo</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default LocationSection;
