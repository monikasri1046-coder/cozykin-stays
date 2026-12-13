import { isApiEnabled } from '../../services/apiClient';
import { Roommates as LiveSection } from '../../live/Connections';
import React, { useState } from 'react';
import {
  MapPin,
  Briefcase,
  CheckCircle2,
  Clock,
  X,
  MessageSquare,
  SlidersHorizontal,
  RotateCcw,
  Sparkles,
  Heart,
} from 'lucide-react';
import { roommatesData } from '../../data/roommatesData';
import { useAuth } from '../../context/AuthContext';
import {
  getSavedUserPreferences,
  calculateCompatibilityReport,
} from '../../services/roommatePreferencesService';
import {
  MATCH_STATUS,
  MUTUAL_MATCH_STATUS,
  getMatchRequests,
  findActiveRequestForCandidate,
  sendMatchInterest,
  cancelMatchRequest,
} from '../../services/matchRequestService';
import './FindRoommateSection.css';

function getCategoryBadgeClass(category) {
  if (category === 'Excellent Match') return 'cat-excellent';
  if (category === 'Good Match') return 'cat-good';
  if (category === 'Average Match') return 'cat-average';
  if (category === 'Low Compatibility') return 'cat-low';
  return 'cat-neutral';
}

const INITIAL_FILTERS = {
  city: '',
  occupation: 'All',
  maxBudget: '',
  roomSharingPreference: 'All',
  bathroomPreference: 'All',
  acPreference: 'All',
  sleepingTime: 'All',
  wakeUpTime: 'All',
  foodHabits: 'All',
  smokingPreference: 'All',
  drinkingPreference: 'All',
  cleanliness: 'All',
  noisePreference: 'All',
  visitors: 'All',
  pets: 'All',
  workSchedule: 'All',
};

function matchesPreferenceFilter(filterValue, candidateValue) {
  if (filterValue === 'All') return true;
  if (!candidateValue) return false;
  if (candidateValue === 'No Preference' || candidateValue === 'Flexible') {
    return true;
  }
  return candidateValue === filterValue;
}

function FindRoommateSection({ embedded = false }) {
  const { user } = useAuth();
  const savedUserPrefs = getSavedUserPreferences(user?.id);

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [matchRequests, setMatchRequests] = useState(() =>
    getMatchRequests(user?.id, user?.name)
  );
  const [requestNotice, setRequestNotice] = useState('');

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const resetFilters = () => {
    setFilters(INITIAL_FILTERS);
  };

  const handleSendInterest = async (person) => {
    setRequestNotice('');
    try {
      const updated = await sendMatchInterest({
        senderId: user?.id,
        senderName: user?.name,
        candidate: person,
        compatibilityPercentage: person.report.score,
      });
      setMatchRequests(updated);
      setRequestNotice(
        `Interest sent to ${person.name} (${person.report.score}% match). Status: Pending.`
      );
    } catch (err) {
      setRequestNotice(err.message || 'Unable to send interest.');
    }
  };

  const handleCancelRequest = async (requestId, personName) => {
    setRequestNotice('');
    try {
      const updated = await cancelMatchRequest(requestId, user?.id, user?.name);
      setMatchRequests(updated);
      setRequestNotice(`Cancelled pending request to ${personName}.`);
    } catch (err) {
      setRequestNotice(err.message || 'Unable to cancel request.');
    }
  };

  const filteredRoommates = roommatesData
    .map((person) => {
      const report = calculateCompatibilityReport(savedUserPrefs, person, user?.id);
      return {
        ...person,
        report,
        compatibility: report.score ?? 0,
      };
    })
    .filter((person) => {
      if (!person.report.eligible) return false;
      const prefs = person.preferences || {};
      const matchesCity =
        !filters.city.trim() ||
        person.preferredLocation.toLowerCase().includes(filters.city.toLowerCase()) ||
        person.city.toLowerCase().includes(filters.city.toLowerCase());
      const matchesOccupation =
        filters.occupation === 'All' || person.occupation === filters.occupation;
      const matchesBudget =
        !filters.maxBudget || person.budget <= Number(filters.maxBudget);

      return (
        matchesCity &&
        matchesOccupation &&
        matchesBudget &&
        matchesPreferenceFilter(filters.roomSharingPreference, prefs.roomSharingPreference) &&
        matchesPreferenceFilter(filters.bathroomPreference, prefs.bathroomPreference) &&
        matchesPreferenceFilter(filters.acPreference, prefs.acPreference) &&
        matchesPreferenceFilter(filters.sleepingTime, prefs.sleepingTime) &&
        matchesPreferenceFilter(filters.wakeUpTime, prefs.wakeUpTime) &&
        matchesPreferenceFilter(filters.foodHabits, prefs.foodHabits) &&
        matchesPreferenceFilter(filters.smokingPreference, prefs.smokingPreference) &&
        matchesPreferenceFilter(filters.drinkingPreference, prefs.drinkingPreference) &&
        matchesPreferenceFilter(filters.cleanliness, prefs.cleanliness) &&
        matchesPreferenceFilter(filters.noisePreference, prefs.noisePreference) &&
        matchesPreferenceFilter(filters.visitors, prefs.visitors) &&
        matchesPreferenceFilter(filters.pets, prefs.pets) &&
        matchesPreferenceFilter(filters.workSchedule, prefs.workSchedule)
      );
    })
    .sort((a, b) => (b.report.score ?? -1) - (a.report.score ?? -1));

  const content = (
    <>
      {!embedded && (
        <div className="section-header">
          <span className="section-badge">Roommate Matching</span>
          <h2 className="section-title">Find Someone You Can Connect With</h2>
          <p className="section-subtitle">
            Finding the right roommate is just as important as finding the right
            place. Connect with people who share similar interests, habits,
            budgets, and living preferences.
          </p>
        </div>
      )}

      {/* Primary Filter Bar */}
      <div className="roommate-filter-panel">
        <div className="roommate-filter-bar">
          <div className="filter-field">
            <label htmlFor="rm-city">Preferred Location</label>
            <input
              id="rm-city"
              name="city"
              type="text"
              placeholder="e.g. Bengaluru, Pune, Mumbai"
              value={filters.city}
              onChange={handleFilterChange}
            />
          </div>

          <div className="filter-field">
            <label htmlFor="rm-occupation">Category / Occupation</label>
            <select
              id="rm-occupation"
              name="occupation"
              value={filters.occupation}
              onChange={handleFilterChange}
            >
              <option value="All">All (18–40)</option>
              <option value="Working Professional">Working Professional</option>
              <option value="Student">Student</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="rm-budget">Monthly Budget (Max ₹/mo)</label>
            <input
              id="rm-budget"
              name="maxBudget"
              type="number"
              min="0"
              placeholder="e.g. 18000"
              value={filters.maxBudget}
              onChange={handleFilterChange}
            />
          </div>
        </div>

        <div className="roommate-filter-toolbar">
          <button
            type="button"
            className="btn btn-outline filter-toggle-btn"
            onClick={() => setShowAdvancedFilters((prev) => !prev)}
          >
            <SlidersHorizontal size={16} />
            <span>
              {showAdvancedFilters
                ? 'Hide Preference Filters'
                : 'Filter by All 15 Roommate Preferences'}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-outline filter-reset-btn"
            onClick={resetFilters}
          >
            <RotateCcw size={15} />
            <span>Reset Filters</span>
          </button>
        </div>

        {showAdvancedFilters && (
          <div className="roommate-advanced-filters">
            <div className="filter-field">
              <label htmlFor="rm-sharing">Room Sharing</label>
              <select
                id="rm-sharing"
                name="roomSharingPreference"
                value={filters.roomSharingPreference}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Private Room">Private Room</option>
                <option value="2-Sharing">2-Sharing</option>
                <option value="3-Sharing">3-Sharing</option>
                <option value="Flexible">Flexible</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-bathroom">Bathroom Preference</label>
              <select
                id="rm-bathroom"
                name="bathroomPreference"
                value={filters.bathroomPreference}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Attached">Attached</option>
                <option value="Shared">Shared</option>
                <option value="No Preference">No Preference</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-ac">AC Preference</label>
              <select
                id="rm-ac"
                name="acPreference"
                value={filters.acPreference}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="AC Required">AC Required</option>
                <option value="Non-AC">Non-AC</option>
                <option value="No Preference">No Preference</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-sleep">Sleeping Time</label>
              <select
                id="rm-sleep"
                name="sleepingTime"
                value={filters.sleepingTime}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Before 10 PM">Before 10 PM</option>
                <option value="10 PM – 12 AM">10 PM – 12 AM</option>
                <option value="After 12 AM">After 12 AM</option>
                <option value="Flexible">Flexible</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-wake">Wake-up Time</label>
              <select
                id="rm-wake"
                name="wakeUpTime"
                value={filters.wakeUpTime}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Before 6 AM">Before 6 AM</option>
                <option value="6 AM – 8 AM">6 AM – 8 AM</option>
                <option value="After 8 AM">After 8 AM</option>
                <option value="Flexible">Flexible</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-food">Food Habits</label>
              <select
                id="rm-food"
                name="foodHabits"
                value={filters.foodHabits}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Vegetarian">Vegetarian</option>
                <option value="Non-Vegetarian">Non-Vegetarian</option>
                <option value="Vegan">Vegan</option>
                <option value="Eggetarian">Eggetarian</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-smoking">Smoking Preference</label>
              <select
                id="rm-smoking"
                name="smokingPreference"
                value={filters.smokingPreference}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Smoker">Smoker</option>
                <option value="Non-Smoker">Non-Smoker</option>
                <option value="No Preference">No Preference</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-drinking">Drinking Preference</label>
              <select
                id="rm-drinking"
                name="drinkingPreference"
                value={filters.drinkingPreference}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Drinker">Drinker</option>
                <option value="Non-Drinker">Non-Drinker</option>
                <option value="Occasionally">Occasionally</option>
                <option value="No Preference">No Preference</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-cleanliness">Cleanliness</label>
              <select
                id="rm-cleanliness"
                name="cleanliness"
                value={filters.cleanliness}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Very Clean">Very Clean</option>
                <option value="Moderate">Moderate</option>
                <option value="Flexible">Flexible</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-noise">Noise Preference</label>
              <select
                id="rm-noise"
                name="noisePreference"
                value={filters.noisePreference}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Quiet Environment">Quiet Environment</option>
                <option value="Moderate Noise">Moderate Noise</option>
                <option value="No Preference">No Preference</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-visitors">Visitors</label>
              <select
                id="rm-visitors"
                name="visitors"
                value={filters.visitors}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Allowed">Allowed</option>
                <option value="Not Allowed">Not Allowed</option>
                <option value="Occasionally">Occasionally</option>
                <option value="No Preference">No Preference</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-pets">Pets</label>
              <select
                id="rm-pets"
                name="pets"
                value={filters.pets}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Pets Allowed">Pets Allowed</option>
                <option value="Pets Not Allowed">Pets Not Allowed</option>
                <option value="No Preference">No Preference</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="rm-work">Work Schedule</label>
              <select
                id="rm-work"
                name="workSchedule"
                value={filters.workSchedule}
                onChange={handleFilterChange}
              >
                <option value="All">All</option>
                <option value="Day Shift">Day Shift</option>
                <option value="Night Shift">Night Shift</option>
                <option value="Flexible">Flexible</option>
                <option value="Student Schedule">Student Schedule</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Request Feedback Banner */}
      {requestNotice && (
        <div className="contact-success" role="status" style={{ marginBottom: 18 }}>
          <CheckCircle2 size={18} />
          <span>{requestNotice}</span>
        </div>
      )}

      {/* Roommate Cards Grid */}
      {filteredRoommates.length === 0 ? (
        <div className="empty-state">
          <p>No roommate profiles match your current filters.</p>
        </div>
      ) : (
        <div className="roommates-grid">
          {filteredRoommates.map((person) => {
            const activeReq = findActiveRequestForCandidate(matchRequests, person.id);
            const isEligibleForRequest =
              person.report.eligible &&
              person.report.score !== null &&
              !person.report.insufficientData;
            return (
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
                      {person.category || person.occupation} &bull; {person.role}
                    </p>
                    <div className="roommate-badges-row">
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

                      <span
                        className={`compatibility-pill ${getCategoryBadgeClass(
                          person.report.category
                        )}`}
                      >
                        <Sparkles size={12} />
                        {person.report.score !== null
                          ? `${person.report.score}% • ${person.report.category}`
                          : 'Insufficient Data'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="roommate-meta">
                  <p>
                    <MapPin size={15} />
                    <strong>Location:</strong> {person.preferredLocation}
                  </p>
                  <p className="roommate-budget">
                    <strong>Monthly Budget:</strong> ₹{person.budget.toLocaleString('en-IN')}/month
                  </p>
                  <p className="roommate-compared-count">
                    <strong>Preferences Compared:</strong> {person.report.comparedCount} /{' '}
                    {person.report.totalCategories}
                    {person.report.insufficientData && ' (Save more preferences for higher accuracy)'}
                  </p>
                </div>

                <div className="compatibility-mini-breakdown">
                  {person.report.breakdown
                    .filter((b) => b.score !== null)
                    .slice(0, 4)
                    .map((item) => (
                      <div key={item.key} className="breakdown-row">
                        <span>{item.label.replace(' Compatibility', '').replace(' Preference', '')}</span>
                        <strong>{item.score}%</strong>
                      </div>
                    ))}
                </div>

                <div className="lifestyle-tags">
                  {person.lifestyle.map((tag) => (
                    <span className="lifestyle-tag" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="roommate-card-actions">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setSelectedProfile(person)}
                  >
                    View Profile
                  </button>
                  {activeReq ? (
                    activeReq.mutualMatchStatus === MUTUAL_MATCH_STATUS.CONFIRMED ? (
                      <button type="button" className="btn btn-primary" disabled>
                        <CheckCircle2 size={15} />
                        <span>Mutual Match</span>
                      </button>
                    ) : activeReq.overallRequestStatus === MATCH_STATUS.PENDING &&
                      activeReq.direction === 'Sent' ? (
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => handleCancelRequest(activeReq.id, person.name)}
                      >
                        <X size={15} />
                        <span>Cancel Request</span>
                      </button>
                    ) : (
                      <button type="button" className="btn btn-navy" disabled>
                        <Clock size={15} />
                        <span>Pending</span>
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!isEligibleForRequest}
                      title={
                        isEligibleForRequest
                          ? 'Send roommate interest'
                          : 'Save your preferences in My Preferences first to check compatibility.'
                      }
                      onClick={() => handleSendInterest(person)}
                    >
                      <Heart size={15} />
                      <span>Send Interest</span>
                    </button>
                  )}
                </div>
                {!isEligibleForRequest && !activeReq && (
                  <p style={{ fontSize: '0.76rem', color: '#dc2626', marginTop: 6 }}>
                    Complete your preferences in My Preferences to unlock Send Interest.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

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
                    {selectedProfile.category || selectedProfile.occupation} &bull;{' '}
                    {selectedProfile.role}
                  </p>
                  <div className="roommate-badges-row">
                    <span className="facility-tag">{selectedProfile.verifiedStatus}</span>
                    <span className="compatibility-pill">
                      <Sparkles size={12} />
                      {selectedProfile.compatibility}% Match
                    </span>
                  </div>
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

              {/* Compatibility Breakdown Section */}
              {selectedProfile.report && (
                <div className="modal-preferences-section">
                  <h4>
                    Compatibility Breakdown ({selectedProfile.report.score ?? 0}% &bull;{' '}
                    {selectedProfile.report.category})
                  </h4>
                  <div className="modal-prefs-grid">
                    {selectedProfile.report.breakdown.map((item) => (
                      <div key={item.key}>
                        <span>
                          {item.label} ({item.weight}%)
                        </span>
                        <strong>{item.score !== null ? `${item.score}%` : 'Not Provided'}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Complete Roommate Preferences Section */}
              <div className="modal-preferences-section">
                <h4>Roommate Preferences</h4>
                <div className="modal-prefs-grid">
                  <div>
                    <span>Room Sharing</span>
                    <strong>{selectedProfile.preferences?.roomSharingPreference}</strong>
                  </div>
                  <div>
                    <span>Bathroom</span>
                    <strong>{selectedProfile.preferences?.bathroomPreference}</strong>
                  </div>
                  <div>
                    <span>AC Preference</span>
                    <strong>{selectedProfile.preferences?.acPreference}</strong>
                  </div>
                  <div>
                    <span>Sleeping Time</span>
                    <strong>{selectedProfile.preferences?.sleepingTime}</strong>
                  </div>
                  <div>
                    <span>Wake-up Time</span>
                    <strong>{selectedProfile.preferences?.wakeUpTime}</strong>
                  </div>
                  <div>
                    <span>Food Habits</span>
                    <strong>{selectedProfile.preferences?.foodHabits}</strong>
                  </div>
                  <div>
                    <span>Smoking</span>
                    <strong>{selectedProfile.preferences?.smokingPreference}</strong>
                  </div>
                  <div>
                    <span>Drinking</span>
                    <strong>{selectedProfile.preferences?.drinkingPreference}</strong>
                  </div>
                  <div>
                    <span>Cleanliness</span>
                    <strong>{selectedProfile.preferences?.cleanliness}</strong>
                  </div>
                  <div>
                    <span>Noise</span>
                    <strong>{selectedProfile.preferences?.noisePreference}</strong>
                  </div>
                  <div>
                    <span>Visitors</span>
                    <strong>{selectedProfile.preferences?.visitors}</strong>
                  </div>
                  <div>
                    <span>Pets</span>
                    <strong>{selectedProfile.preferences?.pets}</strong>
                  </div>
                  <div>
                    <span>Work Schedule</span>
                    <strong>{selectedProfile.preferences?.workSchedule}</strong>
                  </div>
                </div>
              </div>

              {(() => {
                const modalReq = findActiveRequestForCandidate(matchRequests, selectedProfile.id);
                const modalEligible =
                  selectedProfile.report?.eligible &&
                  selectedProfile.report?.score !== null &&
                  !selectedProfile.report?.insufficientData;

                if (modalReq) {
                  return (
                    <div className="contact-success">
                      <CheckCircle2 size={18} />
                      <span>
                        Match request status with {selectedProfile.name}:{' '}
                        <strong>{modalReq.mutualMatchStatus}</strong>
                      </span>
                    </div>
                  );
                }

                return (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    disabled={!modalEligible}
                    onClick={() => handleSendInterest(selectedProfile)}
                  >
                    <MessageSquare size={18} />
                    {modalEligible
                      ? `Send Interest to ${selectedProfile.name.split(' ')[0]}`
                      : 'Complete Preferences to Send Interest'}
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div className="roommate-embedded">{content}</div>;
  }

  return (
    <section className="section roommate-section" id="find-roommate">
      <div className="container">{content}</div>
    </section>
  );
}

export default isApiEnabled() ? LiveSection : FindRoommateSection;
