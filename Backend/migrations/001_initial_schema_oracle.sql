-- ============================================================================
-- Cozykin Stays – Oracle Database Schema Script (SQL*Plus Compatible)
-- Run in SQL*Plus: @migrations/001_initial_schema_oracle.sql
-- Covers all 34 normalized tables, constraints, indexes, and role seeds.
-- ============================================================================

-- 1. roles
CREATE TABLE roles (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name VARCHAR2(50) NOT NULL UNIQUE,
  description VARCHAR2(255),
  permissions_json CLOB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. users
CREATE TABLE users (
  id VARCHAR2(40) PRIMARY KEY,
  role_id NUMBER NOT NULL,
  full_name VARCHAR2(150) NOT NULL,
  dob DATE,
  email VARCHAR2(191) NOT NULL UNIQUE,
  normalized_email VARCHAR2(191) NOT NULL UNIQUE,
  mobile VARCHAR2(20) NOT NULL UNIQUE,
  normalized_mobile VARCHAR2(20) NOT NULL UNIQUE,
  password_hash VARCHAR2(255) NOT NULL,
  user_category VARCHAR2(30) DEFAULT 'Student' CHECK (user_category IN ('Student', 'Employee', 'Fresh Graduate', 'Self-Employed', 'Other')),
  occupation_details VARCHAR2(255),
  gender VARCHAR2(30) DEFAULT 'Prefer not to say' CHECK (gender IN ('Male', 'Female', 'Other', 'Prefer not to say')),
  city VARCHAR2(100),
  locality VARCHAR2(120),
  preferred_location VARCHAR2(150),
  profile_photo_path VARCHAR2(255),
  email_verified NUMBER(1) DEFAULT 0 CHECK (email_verified IN (0, 1)),
  mobile_verified NUMBER(1) DEFAULT 0 CHECK (mobile_verified IN (0, 1)),
  verification_status VARCHAR2(30) DEFAULT 'Pending' CHECK (verification_status IN ('Pending', 'Under Review', 'Verified', 'Rejected', 'Suspended')),
  account_status VARCHAR2(30) DEFAULT 'PendingVerification' CHECK (account_status IN ('Active', 'Suspended', 'Blocked', 'PendingVerification', 'Deleted')),
  block_reason VARCHAR2(255),
  failed_login_attempts NUMBER DEFAULT 0,
  lockout_until TIMESTAMP,
  admin_permissions_json CLOB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
);

CREATE INDEX idx_users_status ON users(account_status, verification_status);
CREATE INDEX idx_users_role ON users(role_id);

-- 3. otp_verifications
CREATE TABLE otp_verifications (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id VARCHAR2(40),
  channel VARCHAR2(10) NOT NULL CHECK (channel IN ('email', 'mobile')),
  target_identifier VARCHAR2(191) NOT NULL,
  purpose VARCHAR2(30) DEFAULT 'registration' CHECK (purpose IN ('registration', 'password_reset', 'email_change', 'mobile_change')),
  otp_hash VARCHAR2(128) NOT NULL,
  attempts_used NUMBER DEFAULT 0,
  expires_at TIMESTAMP NOT NULL,
  verified_at TIMESTAMP,
  invalidated NUMBER(1) DEFAULT 0 CHECK (invalidated IN (0, 1)),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_otp_target ON otp_verifications(target_identifier, channel, purpose);

-- 4. user_sessions
CREATE TABLE user_sessions (
  id VARCHAR2(64) PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL,
  refresh_token_hash VARCHAR2(128) NOT NULL,
  device_id VARCHAR2(80),
  device_name VARCHAR2(120),
  browser VARCHAR2(120),
  ip_address VARCHAR2(64),
  is_active NUMBER(1) DEFAULT 1 CHECK (is_active IN (0, 1)),
  last_active_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP NOT NULL,
  revoked_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_sessions_user ON user_sessions(user_id, is_active);

-- 5. user_verifications
CREATE TABLE user_verifications (
  id VARCHAR2(40) PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL UNIQUE,
  document_type VARCHAR2(40) NOT NULL CHECK (document_type IN ('Aadhaar Card', 'Passport', 'Driving Licence', 'Voter ID')),
  identity_ref_hash VARCHAR2(128) NOT NULL UNIQUE,
  masked_ref VARCHAR2(40),
  liveness_provider VARCHAR2(80) DEFAULT 'ManualAdminReview',
  liveness_score NUMBER(5,2),
  liveness_passed NUMBER(1) DEFAULT 0 CHECK (liveness_passed IN (0, 1)),
  face_match_passed NUMBER(1) DEFAULT 0 CHECK (face_match_passed IN (0, 1)),
  status VARCHAR2(30) DEFAULT 'Under Review' CHECK (status IN ('Pending', 'Under Review', 'Verified', 'Rejected', 'Suspended')),
  reviewer_id VARCHAR2(40),
  review_notes CLOB,
  reviewed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_verif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 6. user_documents
CREATE TABLE user_documents (
  id VARCHAR2(40) PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL,
  verification_id VARCHAR2(40),
  doc_role VARCHAR2(30) NOT NULL CHECK (doc_role IN ('id_front', 'id_back', 'live_selfie', 'emergency_proof', 'room_condition')),
  encrypted_file_path VARCHAR2(255) NOT NULL,
  iv_hex VARCHAR2(64) NOT NULL,
  auth_tag_hex VARCHAR2(64) NOT NULL,
  mime_type VARCHAR2(80) NOT NULL,
  file_size_bytes NUMBER NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_docs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 7. user_preferences
CREATE TABLE user_preferences (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL UNIQUE,
  min_budget NUMBER DEFAULT 5000,
  max_budget NUMBER DEFAULT 15000,
  preferred_location VARCHAR2(150),
  sleeping_time VARCHAR2(20) DEFAULT '23:00',
  wake_up_time VARCHAR2(20) DEFAULT '07:00',
  food_habits VARCHAR2(30) DEFAULT 'No Preference' CHECK (food_habits IN ('Vegetarian', 'Non-Vegetarian', 'Vegan', 'Eggetarian', 'No Preference')),
  smoking_preference VARCHAR2(30) DEFAULT 'Non-Smoker' CHECK (smoking_preference IN ('Smoker', 'Non-Smoker', 'No Preference')),
  drinking_preference VARCHAR2(30) DEFAULT 'No Preference' CHECK (drinking_preference IN ('Drinker', 'Non-Drinker', 'Occasionally', 'No Preference')),
  cleanliness VARCHAR2(30) DEFAULT 'Moderate' CHECK (cleanliness IN ('Very Clean', 'Moderate', 'Flexible')),
  noise_preference VARCHAR2(30) DEFAULT 'Quiet Environment' CHECK (noise_preference IN ('Quiet Environment', 'Moderate Noise', 'No Preference')),
  visitors_preference VARCHAR2(30) DEFAULT 'Occasionally' CHECK (visitors_preference IN ('Allowed', 'Not Allowed', 'Occasionally', 'No Preference')),
  pets_preference VARCHAR2(30) DEFAULT 'No Preference' CHECK (pets_preference IN ('Pets Allowed', 'Pets Not Allowed', 'No Preference')),
  ac_preference VARCHAR2(30) DEFAULT 'No Preference' CHECK (ac_preference IN ('AC Required', 'Non-AC', 'No Preference')),
  bathroom_preference VARCHAR2(30) DEFAULT 'No Preference' CHECK (bathroom_preference IN ('Attached', 'Shared', 'No Preference')),
  work_schedule VARCHAR2(30) DEFAULT 'Student Schedule' CHECK (work_schedule IN ('Day Shift', 'Night Shift', 'Flexible', 'Student Schedule')),
  room_sharing_preference VARCHAR2(80) DEFAULT '2-Sharing',
  daily_routine VARCHAR2(80) DEFAULT 'Flexible',
  social_habits VARCHAR2(80) DEFAULT 'Balanced',
  additional_notes CLOB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_prefs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 8. rooms
CREATE TABLE rooms (
  id VARCHAR2(40) PRIMARY KEY,
  room_number VARCHAR2(40) NOT NULL,
  room_name VARCHAR2(150) NOT NULL,
  location VARCHAR2(150) NOT NULL,
  address VARCHAR2(255) NOT NULL,
  monthly_rent NUMBER(10,2) NOT NULL,
  security_deposit NUMBER(10,2) NOT NULL,
  electricity_charges NUMBER(10,2) DEFAULT 0,
  water_charges NUMBER(10,2) DEFAULT 0,
  internet_charges NUMBER(10,2) DEFAULT 0,
  room_type VARCHAR2(80) NOT NULL,
  total_beds NUMBER NOT NULL,
  available_beds NUMBER NOT NULL,
  bathroom_type VARCHAR2(20) DEFAULT 'Attached' CHECK (bathroom_type IN ('Attached', 'Shared')),
  ac_available NUMBER(1) DEFAULT 1 CHECK (ac_available IN (0, 1)),
  description CLOB,
  house_rules CLOB,
  owner_info VARCHAR2(150),
  availability_status VARCHAR2(30) DEFAULT 'Available' CHECK (availability_status IN ('Available', 'Fully Occupied', 'Maintenance', 'Inactive')),
  expected_availability_date DATE,
  created_by VARCHAR2(40),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_rooms_location ON rooms(location, availability_status);

-- 9. room_images
CREATE TABLE room_images (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id VARCHAR2(40) NOT NULL,
  image_url VARCHAR2(255) NOT NULL,
  is_primary NUMBER(1) DEFAULT 0 CHECK (is_primary IN (0, 1)),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rimg_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);

-- 10. room_amenities
CREATE TABLE room_amenities (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id VARCHAR2(40) NOT NULL,
  amenity_name VARCHAR2(100) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ramen_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);

-- 11. bookings
CREATE TABLE bookings (
  id VARCHAR2(40) PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL,
  room_id VARCHAR2(40) NOT NULL,
  joining_date DATE NOT NULL,
  stay_duration_months NUMBER NOT NULL,
  monthly_rent NUMBER(10,2) NOT NULL,
  security_deposit NUMBER(10,2) NOT NULL,
  agreement_accepted NUMBER(1) DEFAULT 0 CHECK (agreement_accepted IN (0, 1)),
  agreement_accepted_at TIMESTAMP,
  status VARCHAR2(30) DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Payment Pending', 'Confirmed', 'Cancelled', 'Completed')),
  admin_notes CLOB,
  approved_by VARCHAR2(40),
  approved_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bkg_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_bkg_room FOREIGN KEY (room_id) REFERENCES rooms(id)
);

CREATE INDEX idx_bookings_user ON bookings(user_id, status);
CREATE INDEX idx_bookings_room ON bookings(room_id, status);

-- 12. room_memberships
CREATE TABLE room_memberships (
  id VARCHAR2(40) PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL,
  room_id VARCHAR2(40) NOT NULL,
  booking_id VARCHAR2(40) NOT NULL,
  bed_number VARCHAR2(20) NOT NULL,
  status VARCHAR2(30) DEFAULT 'PendingCheckIn' CHECK (status IN ('PendingCheckIn', 'Active', 'LeavingPending', 'CheckedOut', 'Replaced')),
  joined_at TIMESTAMP,
  left_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mem_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_mem_room FOREIGN KEY (room_id) REFERENCES rooms(id),
  CONSTRAINT fk_mem_bkg FOREIGN KEY (booking_id) REFERENCES bookings(id)
);

CREATE INDEX idx_membership_active ON room_memberships(user_id, status);
CREATE INDEX idx_membership_room ON room_memberships(room_id, status);

-- 13. check_in_records
CREATE TABLE check_in_records (
  id VARCHAR2(40) PRIMARY KEY,
  booking_id VARCHAR2(40) NOT NULL UNIQUE,
  user_id VARCHAR2(40) NOT NULL,
  room_id VARCHAR2(40) NOT NULL,
  bed_number VARCHAR2(20) NOT NULL,
  early_checkin_approved NUMBER(1) DEFAULT 0 CHECK (early_checkin_approved IN (0, 1)),
  agreement_accepted NUMBER(1) DEFAULT 0 CHECK (agreement_accepted IN (0, 1)),
  agreement_accepted_at TIMESTAMP,
  condition_photos_json CLOB,
  checked_in_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_chkin_bkg FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT fk_chkin_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_chkin_room FOREIGN KEY (room_id) REFERENCES rooms(id)
);

-- 14. check_out_records
CREATE TABLE check_out_records (
  id VARCHAR2(40) PRIMARY KEY,
  booking_id VARCHAR2(40) NOT NULL,
  user_id VARCHAR2(40) NOT NULL,
  room_id VARCHAR2(40) NOT NULL,
  requested_leaving_date DATE NOT NULL,
  actual_leaving_date DATE,
  reason CLOB,
  stay_duration_summary VARCHAR2(80),
  pending_rent NUMBER(10,2) DEFAULT 0,
  damage_charges NUMBER(10,2) DEFAULT 0,
  other_charges NUMBER(10,2) DEFAULT 0,
  refundable_deposit NUMBER(10,2) DEFAULT 0,
  inspection_json CLOB,
  inspection_remarks CLOB,
  final_photos_json CLOB,
  status VARCHAR2(20) DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Completed')),
  reviewed_by VARCHAR2(40),
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_chkout_bkg FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT fk_chkout_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_chkout_room FOREIGN KEY (room_id) REFERENCES rooms(id)
);

-- 15. match_requests
CREATE TABLE match_requests (
  id VARCHAR2(40) PRIMARY KEY,
  sender_id VARCHAR2(40) NOT NULL,
  receiver_id VARCHAR2(40) NOT NULL,
  compatibility_score NUMBER(5,2) NOT NULL,
  status VARCHAR2(30) DEFAULT 'Pending' CHECK (status IN ('Pending', 'ReceiverAccepted', 'MutualConfirmed', 'Rejected', 'Cancelled')),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mreq_sender FOREIGN KEY (sender_id) REFERENCES users(id),
  CONSTRAINT fk_mreq_receiver FOREIGN KEY (receiver_id) REFERENCES users(id),
  CONSTRAINT uq_match_pair UNIQUE (sender_id, receiver_id)
);

-- 16. match_acceptances
CREATE TABLE match_acceptances (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_request_id VARCHAR2(40) NOT NULL,
  user_id VARCHAR2(40) NOT NULL,
  decision VARCHAR2(20) NOT NULL CHECK (decision IN ('Accepted', 'Rejected')),
  decided_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_macc_req FOREIGN KEY (match_request_id) REFERENCES match_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_macc_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT uq_acceptance UNIQUE (match_request_id, user_id)
);

-- 17. roommate_matches
CREATE TABLE roommate_matches (
  id VARCHAR2(40) PRIMARY KEY,
  user_one_id VARCHAR2(40) NOT NULL,
  user_two_id VARCHAR2(40) NOT NULL,
  compatibility_score NUMBER(5,2) NOT NULL,
  status VARCHAR2(20) DEFAULT 'Active' CHECK (status IN ('Active', 'Blocked', 'Ended')),
  confirmed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rmatch_u1 FOREIGN KEY (user_one_id) REFERENCES users(id),
  CONSTRAINT fk_rmatch_u2 FOREIGN KEY (user_two_id) REFERENCES users(id)
);

-- 18. roommate_chats
CREATE TABLE roommate_chats (
  id VARCHAR2(40) PRIMARY KEY,
  match_id VARCHAR2(40) NOT NULL,
  sender_id VARCHAR2(40) NOT NULL,
  receiver_id VARCHAR2(40) NOT NULL,
  message_type VARCHAR2(20) DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'voice')),
  message_text CLOB,
  attachment_url VARCHAR2(255),
  is_read NUMBER(1) DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_chat_match FOREIGN KEY (match_id) REFERENCES roommate_matches(id) ON DELETE CASCADE,
  CONSTRAINT fk_chat_sender FOREIGN KEY (sender_id) REFERENCES users(id),
  CONSTRAINT fk_chat_receiver FOREIGN KEY (receiver_id) REFERENCES users(id)
);

CREATE INDEX idx_chats_match ON roommate_chats(match_id, created_at);

-- 19. replacement_requests
CREATE TABLE replacement_requests (
  id VARCHAR2(40) PRIMARY KEY,
  leaving_user_id VARCHAR2(40) NOT NULL,
  room_id VARCHAR2(40) NOT NULL,
  booking_id VARCHAR2(40) NOT NULL,
  membership_id VARCHAR2(40) NOT NULL,
  expected_leaving_date DATE NOT NULL,
  reason CLOB,
  remaining_tenant_decision VARCHAR2(30) DEFAULT 'Pending' CHECK (remaining_tenant_decision IN ('Pending', 'FindNewRoommate', 'StayAlone')),
  selected_candidate_id VARCHAR2(40),
  status VARCHAR2(40) DEFAULT 'Pending' CHECK (status IN (
    'Draft', 'Pending', 'Under Review', 'Approved', 'Matching',
    'Candidate Found', 'Awaiting Acceptance', 'Awaiting Admin Approval',
    'Payment Pending', 'Confirmed', 'Completed', 'Rejected', 'Cancelled', 'Failed'
  )),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rep_user FOREIGN KEY (leaving_user_id) REFERENCES users(id),
  CONSTRAINT fk_rep_room FOREIGN KEY (room_id) REFERENCES rooms(id),
  CONSTRAINT fk_rep_bkg FOREIGN KEY (booking_id) REFERENCES bookings(id)
);

-- 20. replacement_candidates
CREATE TABLE replacement_candidates (
  id VARCHAR2(40) PRIMARY KEY,
  replacement_request_id VARCHAR2(40) NOT NULL,
  candidate_user_id VARCHAR2(40) NOT NULL,
  compatibility_score NUMBER(5,2) NOT NULL,
  invitation_status VARCHAR2(20) DEFAULT 'Invited' CHECK (invitation_status IN ('Invited', 'Accepted', 'Rejected', 'Expired')),
  responded_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rcand_req FOREIGN KEY (replacement_request_id) REFERENCES replacement_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_rcand_user FOREIGN KEY (candidate_user_id) REFERENCES users(id),
  CONSTRAINT uq_rep_candidate UNIQUE (replacement_request_id, candidate_user_id)
);

-- 21. replacement_approvals
CREATE TABLE replacement_approvals (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  replacement_request_id VARCHAR2(40) NOT NULL,
  approver_id VARCHAR2(40) NOT NULL,
  approver_role VARCHAR2(30) NOT NULL CHECK (approver_role IN ('Admin', 'RemainingTenant', 'PropertyManager')),
  decision VARCHAR2(20) NOT NULL CHECK (decision IN ('Approved', 'Rejected')),
  notes CLOB,
  decided_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rapp_req FOREIGN KEY (replacement_request_id) REFERENCES replacement_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_rapp_user FOREIGN KEY (approver_id) REFERENCES users(id)
);

-- 22. replacement_confirmations
CREATE TABLE replacement_confirmations (
  id VARCHAR2(40) PRIMARY KEY,
  replacement_request_id VARCHAR2(40) NOT NULL UNIQUE,
  old_user_id VARCHAR2(40) NOT NULL,
  new_user_id VARCHAR2(40) NOT NULL,
  new_booking_id VARCHAR2(40) NOT NULL,
  new_membership_id VARCHAR2(40) NOT NULL,
  rent_adjustment_amount NUMBER(10,2) DEFAULT 0,
  payment_id VARCHAR2(40),
  confirmed_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rconf_req FOREIGN KEY (replacement_request_id) REFERENCES replacement_requests(id)
);

-- 23. payments
CREATE TABLE payments (
  id VARCHAR2(40) PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL,
  booking_id VARCHAR2(40),
  replacement_request_id VARCHAR2(40),
  payment_purpose VARCHAR2(30) NOT NULL CHECK (payment_purpose IN ('BookingDeposit', 'MonthlyRent', 'ReplacementFee', 'Settlement')),
  amount NUMBER(10,2) NOT NULL,
  currency VARCHAR2(10) DEFAULT 'INR',
  gateway_order_id VARCHAR2(100) UNIQUE,
  gateway_payment_id VARCHAR2(100) UNIQUE,
  gateway_signature VARCHAR2(255),
  idempotency_key VARCHAR2(100) UNIQUE,
  status VARCHAR2(20) DEFAULT 'Created' CHECK (status IN ('Created', 'Pending', 'Paid', 'Failed', 'Refunded')),
  paid_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_user FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 24. refunds
CREATE TABLE refunds (
  id VARCHAR2(40) PRIMARY KEY,
  payment_id VARCHAR2(40) NOT NULL,
  user_id VARCHAR2(40) NOT NULL,
  amount NUMBER(10,2) NOT NULL,
  reason CLOB,
  status VARCHAR2(20) DEFAULT 'Requested' CHECK (status IN ('Requested', 'Approved', 'Processed', 'Rejected')),
  processed_by VARCHAR2(40),
  processed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ref_pay FOREIGN KEY (payment_id) REFERENCES payments(id),
  CONSTRAINT fk_ref_user FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 25. notifications
CREATE TABLE notifications (
  id VARCHAR2(40) PRIMARY KEY,
  user_id VARCHAR2(40),
  target_role VARCHAR2(20) DEFAULT 'user' CHECK (target_role IN ('user', 'admin', 'superadmin')),
  category VARCHAR2(60) NOT NULL,
  title VARCHAR2(180) NOT NULL,
  message CLOB NOT NULL,
  action_tab VARCHAR2(80),
  event_key VARCHAR2(150) UNIQUE,
  is_read NUMBER(1) DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_notif_user ON notifications(user_id, is_read, created_at);

-- 26. reviews
CREATE TABLE reviews (
  id VARCHAR2(40) PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL,
  room_id VARCHAR2(40) NOT NULL,
  booking_id VARCHAR2(40) NOT NULL UNIQUE,
  cleanliness_rating NUMBER(2) NOT NULL,
  communication_rating NUMBER(2) NOT NULL,
  responsibility_rating NUMBER(2) NOT NULL,
  overall_rating NUMBER(2) NOT NULL,
  written_feedback CLOB NOT NULL,
  moderation_status VARCHAR2(20) DEFAULT 'Approved' CHECK (moderation_status IN ('Approved', 'Reported', 'Removed')),
  report_reason CLOB,
  moderated_by VARCHAR2(40),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rev_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_rev_room FOREIGN KEY (room_id) REFERENCES rooms(id),
  CONSTRAINT fk_rev_bkg FOREIGN KEY (booking_id) REFERENCES bookings(id)
);

-- 27. complaints
CREATE TABLE complaints (
  id VARCHAR2(40) PRIMARY KEY,
  reporter_id VARCHAR2(40) NOT NULL,
  reported_user_id VARCHAR2(40),
  room_id VARCHAR2(40),
  category VARCHAR2(100) NOT NULL,
  description CLOB NOT NULL,
  status VARCHAR2(20) DEFAULT 'Open' CHECK (status IN ('Open', 'Investigating', 'Resolved', 'Dismissed')),
  resolution_notes CLOB,
  resolved_by VARCHAR2(40),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cmp_rep FOREIGN KEY (reporter_id) REFERENCES users(id)
);

-- 28. blocked_users
CREATE TABLE blocked_users (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  blocker_id VARCHAR2(40) NOT NULL,
  blocked_id VARCHAR2(40) NOT NULL,
  reason VARCHAR2(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_blk_blocker FOREIGN KEY (blocker_id) REFERENCES users(id),
  CONSTRAINT fk_blk_blocked FOREIGN KEY (blocked_id) REFERENCES users(id),
  CONSTRAINT uq_block_pair UNIQUE (blocker_id, blocked_id)
);

-- 29. appeals
CREATE TABLE appeals (
  id VARCHAR2(40) PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL,
  reason VARCHAR2(150) NOT NULL,
  details CLOB NOT NULL,
  status VARCHAR2(25) DEFAULT 'Pending Review' CHECK (status IN ('Pending Review', 'Approved', 'Rejected')),
  admin_notes CLOB,
  reviewed_by VARCHAR2(40),
  reviewed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_apl_user FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 30. admin_actions
CREATE TABLE admin_actions (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id VARCHAR2(40) NOT NULL,
  action_type VARCHAR2(100) NOT NULL,
  target_type VARCHAR2(60) NOT NULL,
  target_id VARCHAR2(60) NOT NULL,
  details CLOB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_aact_admin FOREIGN KEY (admin_id) REFERENCES users(id)
);

-- 31. audit_logs
CREATE TABLE audit_logs (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id VARCHAR2(40),
  actor_role VARCHAR2(40),
  action VARCHAR2(150) NOT NULL,
  target VARCHAR2(150),
  details CLOB,
  ip_address VARCHAR2(64),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 32. emergency_requests
CREATE TABLE emergency_requests (
  id VARCHAR2(40) PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL,
  booking_id VARCHAR2(40) NOT NULL,
  room_id VARCHAR2(40) NOT NULL,
  emergency_reason VARCHAR2(120) NOT NULL,
  expected_leaving_date DATE NOT NULL,
  additional_details CLOB,
  supporting_doc_id VARCHAR2(40),
  status VARCHAR2(40) DEFAULT 'Pending Emergency Admin Review' CHECK (status IN ('Pending Emergency Admin Review', 'Approved', 'Rejected', 'Completed')),
  admin_notes CLOB,
  reviewed_by VARCHAR2(40),
  reviewed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_emg_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_emg_bkg FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT fk_emg_room FOREIGN KEY (room_id) REFERENCES rooms(id)
);

-- 33 & 34. DPDP Consents & Data Requests
CREATE TABLE user_consents (
  id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL,
  purpose_id VARCHAR2(80) NOT NULL,
  policy_version VARCHAR2(40) NOT NULL,
  granted NUMBER(1) NOT NULL CHECK (granted IN (0, 1)),
  granted_at TIMESTAMP,
  withdrawn_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cons_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT uq_user_purpose UNIQUE (user_id, purpose_id)
);

CREATE TABLE data_requests (
  id VARCHAR2(40) PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL,
  request_type VARCHAR2(40) NOT NULL CHECK (request_type IN ('Data Access', 'Data Correction', 'Account & Data Deletion')),
  details CLOB,
  status VARCHAR2(35) DEFAULT 'Pending Compliance Review' CHECK (status IN ('Ready for Download', 'Pending Compliance Review', 'Completed')),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dreq_user FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Seed default roles (idempotent MERGE)
MERGE INTO roles r
USING (
  SELECT 'user' AS name, 'Registered resident / student user' AS description, '["profile","rooms","bookings","roommates","chat","replacements","reviews"]' AS perms FROM DUAL
  UNION ALL
  SELECT 'admin', 'Platform administrator', '["users","verifications","rooms","bookings","replacements","checkout","reviews","complaints","security"]' FROM DUAL
  UNION ALL
  SELECT 'superadmin', 'Super administrator with full RBAC control', '["*"]' FROM DUAL
) src
ON (r.name = src.name)
WHEN NOT MATCHED THEN
  INSERT (name, description, permissions_json) VALUES (src.name, src.description, src.perms);

COMMIT;
