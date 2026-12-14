import React, { useState } from 'react';
import {
  Users,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Send,
  Video,
  Flag,
  RefreshCw,
  X,
} from 'lucide-react';
import { getRoomById } from '../../services/roomBookingService';
import { getActiveOccupantsForRoom } from '../../services/checkinService';
import {
  REPLACEMENT_STAGES,
  getActiveReplacementWorkflow,
  initiateReplacementWorkflow,
  decideRemainingTenantOption,
  saveReplacementPreferences,
  searchEligibleReplacementCandidates,
  selectReplacementCandidate,
  candidateRespondToReplacement,
  sendReplacementChatMsg,
  proceedToFinalConfirmation,
  submitFinalConfirmation,
  resetReplacementWorkflow,
} from '../../services/smartReplacementService';
import './SmartReplacement.css';

const STAGE_STEPS = [
  { key: REPLACEMENT_STAGES.INITIATION, label: '1. Initiate' },
  { key: REPLACEMENT_STAGES.REMAINING_DECISION, label: '2. Tenant Choice' },
  { key: REPLACEMENT_STAGES.PREFERENCES, label: '3. Preferences' },
  { key: REPLACEMENT_STAGES.SEARCH_RESULTS, label: '4. Smart Match' },
  { key: REPLACEMENT_STAGES.MUTUAL_ACCEPTANCE, label: '5. Mutual Accept' },
  { key: REPLACEMENT_STAGES.CHAT_VIDEO, label: '6. Chat & Video' },
  { key: REPLACEMENT_STAGES.FINAL_CONFIRMATION, label: '7. Final Confirm' },
  { key: REPLACEMENT_STAGES.ADMIN_APPROVAL, label: '8. Admin Approval' },
  { key: REPLACEMENT_STAGES.COMPLETED, label: '9. Complete' },
];

function SmartReplacementFlow({ user, activeCheckIn }) {
  const [workflow, setWorkflow] = useState(() => getActiveReplacementWorkflow(user?.id));
  const [leavingDate, setLeavingDate] = useState('');
  const [leavingReason, setLeavingReason] = useState('');
  const [chatText, setChatText] = useState('');
  const [videoOpen, setVideoOpen] = useState(false);
  const [profileModal, setProfileModal] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const room = activeCheckIn ? getRoomById(activeCheckIn.roomId) : null;
  const occupants = activeCheckIn ? getActiveOccupantsForRoom(activeCheckIn.roomId) : [];

  const handleInitiate = (e) => {
    e.preventDefault();
    setError('');
    try {
      const wf = initiateReplacementWorkflow({
        userId: user?.id,
        userName: user?.name,
        bookingId: activeCheckIn?.bookingId,
        roomId: activeCheckIn?.roomId,
        roomNumber: activeCheckIn?.roomNumber,
        expectedLeavingDate: leavingDate,
        leavingReason,
      });
      setWorkflow(wf);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRefresh = () => {
    setWorkflow(getActiveReplacementWorkflow(user?.id));
  };

  const handleReset = () => {
    resetReplacementWorkflow(user?.id);
    setWorkflow(null);
    setLeavingDate('');
    setLeavingReason('');
    setNotice('');
    setError('');
  };

  const currentStageIndex = workflow
    ? Math.max(
        0,
        STAGE_STEPS.findIndex((s) => s.key === workflow.stage)
      )
    : 0;

  return (
    <div className="sr-wrap">
      {/* Progress Stepper */}
      <div className="sr-stepper">
        {STAGE_STEPS.map((step, idx) => (
          <div
            key={step.key}
            className={`sr-step ${
              idx < currentStageIndex ? 'done' : idx === currentStageIndex ? 'active' : ''
            }`}
          >
            <span>{step.label}</span>
          </div>
        ))}
      </div>

      {notice && (
        <div className="contact-success" role="status">
          <CheckCircle2 size={17} />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="pref-error-banner" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      )}

      {/* Stage 1: Tenant Departure Initiation */}
      {!workflow && (
        <div className="sr-card">
          <h3>1. Tenant Departure Initiation</h3>
          {!activeCheckIn ? (
            <p className="myroom-muted-note">
              You need an active checked-in room (Module 15) to initiate Smart Replacement Matching.
            </p>
          ) : (
            <form onSubmit={handleInitiate}>
              <div className="sr-info-grid">
                <div>
                  <span>Room Number</span>
                  <strong>{activeCheckIn.roomNumber}</strong>
                </div>
                <div>
                  <span>Current Occupants</span>
                  <strong>{occupants.length} Active</strong>
                </div>
                <div>
                  <span>Room Capacity / Open Beds</span>
                  <strong>
                    {room?.capacity || 2} Total / {room?.availableBeds ?? 1} Open
                  </strong>
                </div>
                <div>
                  <span>Booking &amp; Agreement</span>
                  <strong>{activeCheckIn.bookingId} (Active)</strong>
                </div>
              </div>

              <div className="pref-form-grid">
                <div className="form-group">
                  <label htmlFor="sr-leaving-date">Expected Leaving Date *</label>
                  <input
                    id="sr-leaving-date"
                    type="date"
                    required
                    value={leavingDate}
                    onChange={(e) => setLeavingDate(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="sr-reason">Reason for Leaving (Optional)</label>
                  <input
                    id="sr-reason"
                    type="text"
                    placeholder="e.g. Internship relocation"
                    value={leavingReason}
                    onChange={(e) => setLeavingReason(e.target.value)}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary">
                Request Roommate Replacement
              </button>
            </form>
          )}
        </div>
      )}

      {/* Stage 2: Remaining Tenant Decision */}
      {workflow?.stage === REPLACEMENT_STAGES.REMAINING_DECISION && (
        <div className="sr-card">
          <h3>2. Remaining Tenant Decision</h3>
          <p style={{ marginBottom: 12 }}>
            Departure requested for <strong>{workflow.roomNumber}</strong> on{' '}
            <strong>{workflow.expectedLeavingDate}</strong>. Does the remaining tenant want to find
            a replacement roommate or continue staying alone?
          </p>

          {workflow.soloStayMessage && (
            <div
              className={workflow.soloStayAllowed ? 'contact-success' : 'pref-error-banner'}
              style={{ marginBottom: 14 }}
            >
              <AlertCircle size={17} />
              <span>{workflow.soloStayMessage}</span>
            </div>
          )}

          <div className="sr-btn-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setWorkflow(decideRemainingTenantOption(workflow.id, 'replace'))}
            >
              Find a New Roommate
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setWorkflow(decideRemainingTenantOption(workflow.id, 'solo'))}
            >
              Continue Staying Alone
            </button>
          </div>
        </div>
      )}

      {workflow?.stage === REPLACEMENT_STAGES.SOLO_STAY_COMPLETED && (
        <div className="sr-card">
          <h3>Solo Stay Confirmed</h3>
          <p>{workflow.soloStayMessage}</p>
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleReset}
            style={{ marginTop: 12 }}
          >
            Start New Replacement Workflow
          </button>
        </div>
      )}

      {/* Stage 3: Collect Roommate Preferences */}
      {workflow?.stage === REPLACEMENT_STAGES.PREFERENCES && (
        <div className="sr-card">
          <h3>3. Collect Roommate Preferences</h3>
          <p className="myroom-muted-note" style={{ marginBottom: 14 }}>
            Pre-loaded from your saved profile preferences. Review or adjust before searching.
          </p>
          <div className="pref-form-grid">
            <div className="form-group">
              <label>Preferred Location</label>
              <input
                type="text"
                value={workflow.preferences.preferredLocation}
                onChange={(e) =>
                  setWorkflow({
                    ...workflow,
                    preferences: { ...workflow.preferences, preferredLocation: e.target.value },
                  })
                }
              />
            </div>
            <div className="form-group">
              <label>Max Monthly Budget (₹)</label>
              <input
                type="number"
                value={workflow.preferences.budgetMax}
                onChange={(e) =>
                  setWorkflow({
                    ...workflow,
                    preferences: { ...workflow.preferences, budgetMax: e.target.value },
                  })
                }
              />
            </div>
            <div className="form-group">
              <label>Expected Move-in Date</label>
              <input
                type="date"
                value={workflow.preferences.expectedMoveInDate}
                onChange={(e) =>
                  setWorkflow({
                    ...workflow,
                    preferences: { ...workflow.preferences, expectedMoveInDate: e.target.value },
                  })
                }
              />
            </div>
            <div className="form-group">
              <label>Age Eligibility</label>
              <input type="text" value="18–40 Years (Policy)" disabled />
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              setWorkflow(saveReplacementPreferences(workflow.id, workflow.preferences))
            }
          >
            Save Preferences &amp; Search Eligible Candidates
          </button>
        </div>
      )}

      {/* Stage 4: Smart Replacement Search & Lifestyle Compatibility */}
      {workflow?.stage === REPLACEMENT_STAGES.SEARCH_RESULTS &&
        (() => {
          const candidates = searchEligibleReplacementCandidates(workflow);
          return (
            <div className="sr-card">
              <div className="sr-head-row">
                <h3>4. Smart Replacement Search ({candidates.length} Eligible Candidates)</h3>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() =>
                    setWorkflow({ ...workflow, stage: REPLACEMENT_STAGES.PREFERENCES })
                  }
                >
                  Edit Preferences
                </button>
              </div>

              {candidates.length === 0 ? (
                <p>No eligible, verified replacement candidates match your criteria.</p>
              ) : (
                <div className="sr-candidates-grid">
                  {candidates.map((cand) => (
                    <div key={cand.id} className="sr-candidate-card">
                      <div className="sr-cand-top">
                        <img src={cand.image} alt={cand.name} className="sr-cand-avatar" />
                        <div>
                          <h4>
                            {cand.name}, {cand.age}
                          </h4>
                          <p>{cand.preferredLocation}</p>
                          <div className="sr-badges">
                            <span className="status-pill verified">{cand.verifiedStatus}</span>
                            <span className="compatibility-pill">
                              <Sparkles size={12} /> {cand.compatibility.score}% Match
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="sr-score-mini">
                        <span>Budget: {cand.compatibility.budgetScore}%</span>
                        <span>Location: {cand.compatibility.locationScore}%</span>
                        <span>Lifestyle: {cand.compatibility.lifestyleScore}%</span>
                      </div>

                      <p style={{ fontSize: '0.84rem', marginBottom: 10 }}>
                        <strong>Monthly Budget:</strong> ₹{cand.budget.toLocaleString('en-IN')}/mo
                      </p>

                      <div className="sr-btn-row">
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => setProfileModal(cand)}
                        >
                          View Profile
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => setWorkflow(selectReplacementCandidate(workflow.id, cand))}
                        >
                          Send Interest
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

      {/* Stage 5: Mutual Acceptance */}
      {workflow?.stage === REPLACEMENT_STAGES.MUTUAL_ACCEPTANCE && (
        <div className="sr-card">
          <h3>5. Mutual Acceptance</h3>
          <p style={{ marginBottom: 12 }}>
            Existing tenant accepted <strong>{workflow.selectedCandidate?.name}</strong> (
            {workflow.compatibilityDetails?.score}% Match). Awaiting candidate response:
          </p>
          <div className="sr-btn-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setWorkflow(candidateRespondToReplacement(workflow.id, true))}
            >
              Simulate Candidate Accept
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setWorkflow(candidateRespondToReplacement(workflow.id, false));
                setNotice('Candidate rejected request. Returned to Smart Search results.');
              }}
            >
              Simulate Candidate Reject
            </button>
          </div>
        </div>
      )}

      {/* Stage 6: Private Chat & Video Call */}
      {workflow?.stage === REPLACEMENT_STAGES.CHAT_VIDEO && (
        <div className="sr-card">
          <div className="sr-head-row">
            <h3>6. Private Chat &amp; Optional Video Call ({workflow.selectedCandidate?.name})</h3>
            <div className="sr-btn-row">
              <button
                type="button"
                className="btn btn-navy"
                onClick={() => setVideoOpen((p) => !p)}
              >
                <Video size={15} /> {videoOpen ? 'Close Video Call' : 'Start Video Call'}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setNotice('Report submitted to moderation team.')}
              >
                <Flag size={15} /> Report User
              </button>
            </div>
          </div>

          {videoOpen && (
            <div className="video-call-panel" style={{ borderRadius: 8, marginBottom: 12 }}>
              <strong>
                Optional WebRTC Video Session Active with {workflow.selectedCandidate?.name}
              </strong>
            </div>
          )}

          <div
            className="chat-demo-messages"
            style={{ border: '1px solid var(--slate-200)', borderRadius: 8, marginBottom: 10 }}
          >
            {(workflow.chatMessages || []).map((m, i) => (
              <div key={i} className={`chat-bubble ${m.sender === 'You' ? 'self' : 'other'}`}>
                <strong>{m.sender}:</strong> {m.text} <small>({m.time})</small>
              </div>
            ))}
          </div>

          <form
            className="chat-demo-form"
            style={{ padding: 0, borderTop: 'none', marginBottom: 14 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatText.trim()) return;
              setWorkflow(sendReplacementChatMsg(workflow.id, 'You', chatText));
              setChatText('');
            }}
          >
            <input
              type="text"
              placeholder="Message your replacement match..."
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">
              <Send size={15} /> Send
            </button>
          </form>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setWorkflow(proceedToFinalConfirmation(workflow.id))}
          >
            Proceed to Final Confirmation
          </button>
        </div>
      )}

      {/* Stage 7: Final Mutual Confirmation */}
      {workflow?.stage === REPLACEMENT_STAGES.FINAL_CONFIRMATION && (
        <div className="sr-card">
          <h3>7. Final Mutual Confirmation</h3>
          <p style={{ fontWeight: 600, marginBottom: 12 }}>
            Are you comfortable sharing this room with each other?
          </p>
          <p style={{ fontSize: '0.88rem', marginBottom: 14 }}>
            Existing Tenant Confirmed:{' '}
            <strong>{workflow.existingTenantFinalConfirm ? 'Yes' : 'Pending'}</strong> &bull;
            Candidate ({workflow.selectedCandidate?.name}) Confirmed:{' '}
            <strong>{workflow.candidateFinalConfirm ? 'Yes' : 'Pending'}</strong>
          </p>
          <div className="sr-btn-row">
            {!workflow.existingTenantFinalConfirm && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setWorkflow(submitFinalConfirmation(workflow.id, 'existing', true))}
              >
                Confirm Replacement (Existing Tenant)
              </button>
            )}
            {!workflow.candidateFinalConfirm && (
              <button
                type="button"
                className="btn btn-navy"
                onClick={() => setWorkflow(submitFinalConfirmation(workflow.id, 'candidate', true))}
              >
                Confirm Replacement (Candidate)
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline"
              style={{ borderColor: '#dc2626', color: '#dc2626' }}
              onClick={() => {
                setWorkflow(submitFinalConfirmation(workflow.id, 'existing', false));
                setNotice('Replacement declined. You can now select another candidate.');
              }}
            >
              Decline Replacement
            </button>
          </div>
        </div>
      )}

      {/* Stage 8: Admin Approval Pending */}
      {workflow?.stage === REPLACEMENT_STAGES.ADMIN_APPROVAL && (
        <div className="sr-card">
          <div className="sr-head-row">
            <h3>8. Admin Approval ({workflow.adminStatus})</h3>
            <button type="button" className="btn btn-outline" onClick={handleRefresh}>
              <RefreshCw size={15} /> Refresh Status
            </button>
          </div>
          <p>
            Replacement request <code>{workflow.id}</code> for{' '}
            <strong>{workflow.selectedCandidate?.name}</strong> has been sent to the Admin Dashboard
            for approval.
          </p>
          {workflow.adminComments && (
            <p className="emg-admin-note" style={{ marginTop: 10 }}>
              <strong>Admin Note:</strong> {workflow.adminComments}
            </p>
          )}
        </div>
      )}

      {/* Stage 9: Completed Confirmation */}
      {workflow?.stage === REPLACEMENT_STAGES.COMPLETED && (
        <div className="checkin-success-card">
          <CheckCircle2 size={38} className="checkin-success-icon" />
          <h3>Replacement Confirmed &amp; Membership Created!</h3>
          <div className="sr-info-grid" style={{ width: '100%', textAlign: 'left' }}>
            <div>
              <span>New Tenant</span>
              <strong>{workflow.selectedCandidate?.name}</strong>
            </div>
            <div>
              <span>Room &amp; Accommodation</span>
              <strong>
                {workflow.roomNumber} &bull; {workflow.accommodationName}
              </strong>
            </div>
            <div>
              <span>Booking ID</span>
              <strong>{workflow.newBookingId}</strong>
            </div>
            <div>
              <span>Membership ID</span>
              <strong>{workflow.newMembershipId}</strong>
            </div>
            <div>
              <span>Check-in Date</span>
              <strong>{workflow.proposedCheckInDate}</strong>
            </div>
            <div>
              <span>Monthly Rent</span>
              <strong>₹{Number(workflow.monthlyRent).toLocaleString('en-IN')}/mo</strong>
            </div>
            <div>
              <span>Booking Status</span>
              <strong>Booking Confirmed</strong>
            </div>
            <div>
              <span>Admin Approval</span>
              <strong>{workflow.adminStatus}</strong>
            </div>
          </div>
          <button type="button" className="btn btn-outline" onClick={handleReset}>
            Start Another Replacement
          </button>
        </div>
      )}

      {/* Candidate Profile Modal */}
      {profileModal && (
        <div className="modal-backdrop" onClick={() => setProfileModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setProfileModal(null)}>
              <X size={18} />
            </button>
            <div className="modal-body">
              <h3>
                {profileModal.name}, {profileModal.age} ({profileModal.compatibility.score}% Match)
              </h3>
              <p style={{ margin: '8px 0' }}>{profileModal.bio}</p>
              <h4 style={{ marginTop: 12 }}>Matching Preferences</h4>
              <ul style={{ paddingLeft: 18, fontSize: '0.85rem' }}>
                {profileModal.compatibility.matchingPrefs.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
              {profileModal.compatibility.differingPrefs.length > 0 && (
                <>
                  <h4 style={{ marginTop: 12 }}>Differences</h4>
                  <ul style={{ paddingLeft: 18, fontSize: '0.85rem', color: '#dc2626' }}>
                    {profileModal.compatibility.differingPrefs.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SmartReplacementFlow;
