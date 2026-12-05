import React, { useState } from 'react';
import { MapPin, Briefcase, CheckCircle2, Clock, X, MessageSquare } from 'lucide-react';
import { roommatesData } from '../../data/roommatesData';
import './FindRoommateSection.css';

function FindRoommateSection() {
  const [occupationFilter, setOccupationFilter] = useState('All');
  const [cityFilter, setCityFilter] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [connectSent, setConnectSent] = useState(false);

  const filteredRoommates = roommatesData.filter((person) => {
    const matchesOccupation =
      occupationFilter === 'All' || person.occupation === occupationFilter;
    const matchesCity =
      !cityFilter.trim() ||
      person.preferredLocation.toLowerCase().includes(cityFilter.toLowerCase()) ||
      person.city.toLowerCase().includes(cityFilter.toLowerCase());
    const matchesBudget =
      !maxBudget || person.budget <= Number(maxBudget);

    return matchesOccupation && matchesCity && matchesBudget;
  });

  const openProfile = (person) => {
    setSelectedProfile(person);
    setConnectSent(false);
  };

  return (
    <section className="section roommate-section" id="find-roommate">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">Roommate Matching</span>
          <h2 className="section-title">Find Someone You Can Connect With</h2>
          <p className="section-subtitle">
            Finding the right roommate is just as important as finding the right
            place. Connect with people who share similar interests, habits,
            budgets, and living preferences.
          </p>
        </div>

        {/* Filter Bar */}
        <div className="roommate-filter-bar">
          <div className="filter-field">
            <label htmlFor="rm-city">Preferred Location</label>
            <input
              id="rm-city"
              type="text"
              placeholder="e.g. Bengaluru, Pune, Mumbai"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
            />
          </div>

          <div className="filter-field">
            <label htmlFor="rm-occupation">Occupation</label>
            <select
              id="rm-occupation"
              value={occupationFilter}
              onChange={(e) => setOccupationFilter(e.target.value)}
            >
              <option value="All">All (18–30)</option>
              <option value="Working Professional">Working Professional</option>
              <option value="Student">Student</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="rm-budget">Max Budget (₹/mo)</label>
            <input
              id="rm-budget"
              type="number"
              min="0"
              placeholder="e.g. 18000"
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
            />
          </div>
        </div>

        {/* Roommate Cards Grid */}
        {filteredRoommates.length === 0 ? (
          <div className="empty-state">
            <p>No roommate profiles match your current filters.</p>
          </div>
        ) : (
          <div className="roommates-grid">
            {filteredRoommates.map((person) => (
              <article className="roommate-card" key={person.id}>
                <div className="roommate-card-header">
                  <img
                    src={person.image}
                    alt={person.name}
                    className="roommate-avatar"
                    loading="lazy"
                  />
                  <div className="roommate-identity">
                    <div className="roommate-name-row">
                      <h3>{person.name}</h3>
                      <span className="roommate-age">{person.age} yrs</span>
                    </div>
                    <p className="roommate-occupation">
                      <Briefcase size={14} />
                      {person.occupation} &bull; {person.role}
                    </p>
                    <span
                      className={`profile-verify-pill ${
                        person.verifiedStatus === 'Profile Verified'
                          ? 'verified'
                          : 'pending'
                      }`}
                    >
                      {person.verifiedStatus === 'Profile Verified' ? (
                        <CheckCircle2 size={13} />
                      ) : (
                        <Clock size={13} />
                      )}
                      {person.verifiedStatus}
                    </span>
                  </div>
                </div>

                <div className="roommate-meta">
                  <p>
                    <MapPin size={15} />
                    <strong>Preferred:</strong> {person.preferredLocation}
                  </p>
                  <p className="roommate-budget">
                    <strong>Budget:</strong> ₹{person.budget.toLocaleString('en-IN')}/month
                  </p>
                </div>

                <div className="lifestyle-tags">
                  {person.lifestyle.map((tag) => (
                    <span className="lifestyle-tag" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  className="btn btn-outline roommate-btn"
                  onClick={() => openProfile(person)}
                >
                  View Profile
                </button>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Roommate Profile Modal */}
      {selectedProfile && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedProfile(null)}
        >
          <div className="modal-card profile-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              aria-label="Close profile"
              onClick={() => setSelectedProfile(null)}
            >
              <X size={20} />
            </button>

            <div className="modal-body">
              <div className="profile-modal-top">
                <img
                  src={selectedProfile.image}
                  alt={selectedProfile.name}
                  className="profile-modal-avatar"
                />
                <div>
                  <h3>
                    {selectedProfile.name}, {selectedProfile.age}
                  </h3>
                  <p className="roommate-occupation">
                    <Briefcase size={15} />
                    {selectedProfile.occupation} &bull; {selectedProfile.role}
                  </p>
                  <span className="facility-tag">{selectedProfile.verifiedStatus}</span>
                </div>
              </div>

              <div className="profile-modal-details">
                <p>
                  <strong>Preferred Location:</strong> {selectedProfile.preferredLocation}
                </p>
                <p>
                  <strong>Monthly Budget:</strong> ₹
                  {selectedProfile.budget.toLocaleString('en-IN')}/month
                </p>
                <p>
                  <strong>Target Move-in:</strong> {selectedProfile.moveIn}
                </p>
              </div>

              <p className="modal-desc">{selectedProfile.bio}</p>

              <div className="modal-facilities">
                <h4>Lifestyle Preferences</h4>
                <div className="lifestyle-tags" style={{ marginBottom: '20px' }}>
                  {selectedProfile.lifestyle.map((tag) => (
                    <span className="lifestyle-tag" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {connectSent ? (
                <div className="contact-success">
                  <CheckCircle2 size={18} />
                  <span>
                    Connection request sent to {selectedProfile.name}!
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => setConnectSent(true)}
                >
                  <MessageSquare size={18} />
                  Connect with {selectedProfile.name.split(' ')[0]}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default FindRoommateSection;
