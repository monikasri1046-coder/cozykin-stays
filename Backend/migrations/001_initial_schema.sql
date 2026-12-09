-- Cozykin Stays – Complete Normalized MySQL Schema (cozykin_stays)
-- Covers Modules 1-22, Admin/Super Admin RBAC, and Part 5 Privacy & Anti-Fake Security

CREATE DATABASE IF NOT EXISTS cozykin_stays CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE cozykin_stays;

-- 1. roles
CREATE TABLE IF NOT EXISTS roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  description VARCHAR(255),
  permissions_json JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 2. users
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(40) PRIMARY KEY,
  role_id INT NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  dob DATE NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  normalized_email VARCHAR(191) NOT NULL UNIQUE,
  mobile VARCHAR(20) NOT NULL UNIQUE,
  normalized_mobile VARCHAR(20) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  user_category ENUM('Student', 'Employee', 'Fresh Graduate', 'Self-Employed', 'Other') DEFAULT 'Student',
  occupation_details VARCHAR(255) NULL,
  gender ENUM('Male', 'Female', 'Other', 'Prefer not to say') DEFAULT 'Prefer not to say',
  city VARCHAR(100) NULL,
  locality VARCHAR(120) NULL,
  preferred_location VARCHAR(150) NULL,
  profile_photo_path VARCHAR(255) NULL,
  email_verified BOOLEAN DEFAULT FALSE,
  mobile_verified BOOLEAN DEFAULT FALSE,
  verification_status ENUM('Pending', 'Under Review', 'Verified', 'Rejected', 'Suspended') DEFAULT 'Pending',
  account_status ENUM('Active', 'Suspended', 'Blocked', 'PendingVerification', 'Deleted') DEFAULT 'PendingVerification',
  block_reason VARCHAR(255) NULL,
  failed_login_attempts INT DEFAULT 0,
  lockout_until DATETIME NULL,
  admin_permissions_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (role_id) REFERENCES roles(id),
  INDEX idx_users_status (account_status, verification_status),
  INDEX idx_users_role (role_id)
);

-- 3. otp_verifications (hashed OTPs, 5 min expiry)
CREATE TABLE IF NOT EXISTS otp_verifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(40) NULL,
  channel ENUM('email', 'mobile') NOT NULL,
  target_identifier VARCHAR(191) NOT NULL,
  purpose ENUM('registration', 'password_reset', 'email_change', 'mobile_change') DEFAULT 'registration',
  otp_hash VARCHAR(128) NOT NULL,
  attempts_used INT DEFAULT 0,
  expires_at DATETIME NOT NULL,
  verified_at DATETIME NULL,
  invalidated BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_otp_target (target_identifier, channel, purpose)
);

-- 4. user_sessions
CREATE TABLE IF NOT EXISTS user_sessions (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  refresh_token_hash VARCHAR(128) NOT NULL,
  device_id VARCHAR(80) NULL,
  device_name VARCHAR(120) NULL,
  browser VARCHAR(120) NULL,
  ip_address VARCHAR(64) NULL,
  is_active BOOLEAN DEFAULT TRUE,
  last_active_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sessions_user (user_id, is_active)
);

-- 5. user_verifications
CREATE TABLE IF NOT EXISTS user_verifications (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL UNIQUE,
  document_type ENUM('Aadhaar Card', 'Passport', 'Driving Licence', 'Voter ID') NOT NULL,
  identity_ref_hash VARCHAR(128) NOT NULL UNIQUE,
  masked_ref VARCHAR(40) NULL,
  liveness_provider VARCHAR(80) DEFAULT 'ManualReviewRequired',
  liveness_score DECIMAL(5,2) NULL,
  liveness_passed BOOLEAN DEFAULT FALSE,
  face_match_passed BOOLEAN DEFAULT FALSE,
  status ENUM('Pending', 'Under Review', 'Verified', 'Rejected', 'Suspended') DEFAULT 'Under Review',
  reviewer_id VARCHAR(40) NULL,
  review_notes TEXT NULL,
  reviewed_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 6. user_documents (encrypted private files, never exposed publicly)
CREATE TABLE IF NOT EXISTS user_documents (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  verification_id VARCHAR(40) NULL,
  doc_role ENUM('id_front', 'id_back', 'live_selfie', 'emergency_proof', 'room_condition') NOT NULL,
  encrypted_file_path VARCHAR(255) NOT NULL,
  iv_hex VARCHAR(64) NOT NULL,
  auth_tag_hex VARCHAR(64) NOT NULL,
  mime_type VARCHAR(80) NOT NULL,
  file_size_bytes INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 7. user_preferences
CREATE TABLE IF NOT EXISTS user_preferences (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL UNIQUE,
  min_budget INT DEFAULT 5000,
  max_budget INT DEFAULT 15000,
  preferred_location VARCHAR(150) NULL,
  sleeping_time VARCHAR(20) DEFAULT '23:00',
  wake_up_time VARCHAR(20) DEFAULT '07:00',
  food_habits ENUM('Vegetarian', 'Non-Vegetarian', 'Vegan', 'Eggetarian', 'No Preference') DEFAULT 'No Preference',
  smoking_preference ENUM('Smoker', 'Non-Smoker', 'No Preference') DEFAULT 'Non-Smoker',
  drinking_preference ENUM('Drinker', 'Non-Drinker', 'Occasionally', 'No Preference') DEFAULT 'No Preference',
  cleanliness ENUM('Very Clean', 'Moderate', 'Flexible') DEFAULT 'Moderate',
  noise_preference ENUM('Quiet Environment', 'Moderate Noise', 'No Preference') DEFAULT 'Quiet Environment',
  visitors_preference ENUM('Allowed', 'Not Allowed', 'Occasionally', 'No Preference') DEFAULT 'Occasionally',
  pets_preference ENUM('Pets Allowed', 'Pets Not Allowed', 'No Preference') DEFAULT 'No Preference',
  ac_preference ENUM('AC Required', 'Non-AC', 'No Preference') DEFAULT 'No Preference',
  bathroom_preference ENUM('Attached', 'Shared', 'No Preference') DEFAULT 'No Preference',
  work_schedule ENUM('Day Shift', 'Night Shift', 'Flexible', 'Student Schedule') DEFAULT 'Student Schedule',
  room_sharing_preference VARCHAR(80) DEFAULT '2-Sharing',
  daily_routine VARCHAR(80) DEFAULT 'Flexible',
  social_habits VARCHAR(80) DEFAULT 'Balanced',
  additional_notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 8. rooms
CREATE TABLE IF NOT EXISTS rooms (
  id VARCHAR(40) PRIMARY KEY,
  room_number VARCHAR(40) NOT NULL,
  room_name VARCHAR(150) NOT NULL,
  location VARCHAR(150) NOT NULL,
  address VARCHAR(255) NOT NULL,
  monthly_rent DECIMAL(10,2) NOT NULL,
  security_deposit DECIMAL(10,2) NOT NULL,
  electricity_charges DECIMAL(10,2) DEFAULT 0,
  water_charges DECIMAL(10,2) DEFAULT 0,
  internet_charges DECIMAL(10,2) DEFAULT 0,
  room_type VARCHAR(80) NOT NULL,
  total_beds INT NOT NULL,
  available_beds INT NOT NULL,
  bathroom_type ENUM('Attached', 'Shared') DEFAULT 'Attached',
  ac_available BOOLEAN DEFAULT TRUE,
  description TEXT NULL,
  house_rules TEXT NULL,
  owner_info VARCHAR(150) NULL,
  availability_status ENUM('Available', 'Fully Occupied', 'Maintenance', 'Inactive') DEFAULT 'Available',
  expected_availability_date DATE NULL,
  created_by VARCHAR(40) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_rooms_location (location, availability_status)
);

-- 9. room_images
CREATE TABLE IF NOT EXISTS room_images (
  id INT AUTO_INCREMENT PRIMARY KEY,
  room_id VARCHAR(40) NOT NULL,
  image_url VARCHAR(255) NOT NULL,
  is_primary BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);

-- 10. room_amenities
CREATE TABLE IF NOT EXISTS room_amenities (
  id INT AUTO_INCREMENT PRIMARY KEY,
  room_id VARCHAR(40) NOT NULL,
  amenity_name VARCHAR(100) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);

-- 11. bookings
CREATE TABLE IF NOT EXISTS bookings (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  room_id VARCHAR(40) NOT NULL,
  joining_date DATE NOT NULL,
  stay_duration_months INT NOT NULL,
  monthly_rent DECIMAL(10,2) NOT NULL,
  security_deposit DECIMAL(10,2) NOT NULL,
  agreement_accepted BOOLEAN DEFAULT FALSE,
  agreement_accepted_at DATETIME NULL,
  status ENUM('Pending', 'Approved', 'Rejected', 'Payment Pending', 'Confirmed', 'Cancelled', 'Completed') DEFAULT 'Pending',
  admin_notes TEXT NULL,
  approved_by VARCHAR(40) NULL,
  approved_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (room_id) REFERENCES rooms(id),
  INDEX idx_bookings_user (user_id, status),
  INDEX idx_bookings_room (room_id, status)
);

-- 12. room_memberships
CREATE TABLE IF NOT EXISTS room_memberships (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  room_id VARCHAR(40) NOT NULL,
  booking_id VARCHAR(40) NOT NULL,
  bed_number VARCHAR(20) NOT NULL,
  status ENUM('PendingCheckIn', 'Active', 'LeavingPending', 'CheckedOut', 'Replaced') DEFAULT 'PendingCheckIn',
  joined_at DATETIME NULL,
  left_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (room_id) REFERENCES rooms(id),
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  INDEX idx_membership_active (user_id, status),
  INDEX idx_membership_room (room_id, status)
);

-- 13. check_in_records
CREATE TABLE IF NOT EXISTS check_in_records (
  id VARCHAR(40) PRIMARY KEY,
  booking_id VARCHAR(40) NOT NULL UNIQUE,
  user_id VARCHAR(40) NOT NULL,
  room_id VARCHAR(40) NOT NULL,
  bed_number VARCHAR(20) NOT NULL,
  early_checkin_approved BOOLEAN DEFAULT FALSE,
  agreement_accepted BOOLEAN DEFAULT FALSE,
  agreement_accepted_at DATETIME NULL,
  condition_photos_json JSON NULL,
  checked_in_at DATETIME NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (room_id) REFERENCES rooms(id)
);

-- 14. check_out_records
CREATE TABLE IF NOT EXISTS check_out_records (
  id VARCHAR(40) PRIMARY KEY,
  booking_id VARCHAR(40) NOT NULL,
  user_id VARCHAR(40) NOT NULL,
  room_id VARCHAR(40) NOT NULL,
  requested_leaving_date DATE NOT NULL,
  actual_leaving_date DATE NULL,
  reason TEXT NULL,
  stay_duration_summary VARCHAR(80) NULL,
  pending_rent DECIMAL(10,2) DEFAULT 0,
  damage_charges DECIMAL(10,2) DEFAULT 0,
  other_charges DECIMAL(10,2) DEFAULT 0,
  refundable_deposit DECIMAL(10,2) DEFAULT 0,
  inspection_json JSON NULL,
  inspection_remarks TEXT NULL,
  final_photos_json JSON NULL,
  status ENUM('Pending', 'Approved', 'Rejected', 'Completed') DEFAULT 'Pending',
  reviewed_by VARCHAR(40) NULL,
  completed_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (room_id) REFERENCES rooms(id)
);

-- 15. match_requests
CREATE TABLE IF NOT EXISTS match_requests (
  id VARCHAR(40) PRIMARY KEY,
  sender_id VARCHAR(40) NOT NULL,
  receiver_id VARCHAR(40) NOT NULL,
  compatibility_score DECIMAL(5,2) NOT NULL,
  status ENUM('Pending', 'ReceiverAccepted', 'MutualConfirmed', 'Rejected', 'Cancelled') DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (sender_id) REFERENCES users(id),
  FOREIGN KEY (receiver_id) REFERENCES users(id),
  UNIQUE KEY uq_match_pair (sender_id, receiver_id)
);

-- 16. match_acceptances
CREATE TABLE IF NOT EXISTS match_acceptances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  match_request_id VARCHAR(40) NOT NULL,
  user_id VARCHAR(40) NOT NULL,
  decision ENUM('Accepted', 'Rejected') NOT NULL,
  decided_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (match_request_id) REFERENCES match_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id),
  UNIQUE KEY uq_acceptance (match_request_id, user_id)
);

-- 17. roommate_matches
CREATE TABLE IF NOT EXISTS roommate_matches (
  id VARCHAR(40) PRIMARY KEY,
  user_one_id VARCHAR(40) NOT NULL,
  user_two_id VARCHAR(40) NOT NULL,
  compatibility_score DECIMAL(5,2) NOT NULL,
  status ENUM('Active', 'Blocked', 'Ended') DEFAULT 'Active',
  confirmed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_one_id) REFERENCES users(id),
  FOREIGN KEY (user_two_id) REFERENCES users(id)
);

-- 18. roommate_chats
CREATE TABLE IF NOT EXISTS roommate_chats (
  id VARCHAR(40) PRIMARY KEY,
  match_id VARCHAR(40) NOT NULL,
  sender_id VARCHAR(40) NOT NULL,
  receiver_id VARCHAR(40) NOT NULL,
  message_type ENUM('text', 'image', 'voice') DEFAULT 'text',
  message_text TEXT NULL,
  attachment_url VARCHAR(255) NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (match_id) REFERENCES roommate_matches(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id),
  FOREIGN KEY (receiver_id) REFERENCES users(id),
  INDEX idx_chats_match (match_id, created_at)
);

-- 19. replacement_requests (Module 19)
CREATE TABLE IF NOT EXISTS replacement_requests (
  id VARCHAR(40) PRIMARY KEY,
  leaving_user_id VARCHAR(40) NOT NULL,
  room_id VARCHAR(40) NOT NULL,
  booking_id VARCHAR(40) NOT NULL,
  membership_id VARCHAR(40) NOT NULL,
  expected_leaving_date DATE NOT NULL,
  reason TEXT NULL,
  remaining_tenant_decision ENUM('Pending', 'FindNewRoommate', 'StayAlone') DEFAULT 'Pending',
  selected_candidate_id VARCHAR(40) NULL,
  status ENUM(
    'Draft', 'Pending', 'Under Review', 'Approved', 'Matching',
    'Candidate Found', 'Awaiting Acceptance', 'Awaiting Admin Approval',
    'Payment Pending', 'Confirmed', 'Completed', 'Rejected', 'Cancelled', 'Failed'
  ) DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (leaving_user_id) REFERENCES users(id),
  FOREIGN KEY (room_id) REFERENCES rooms(id),
  FOREIGN KEY (booking_id) REFERENCES bookings(id)
);

-- 20. replacement_candidates
CREATE TABLE IF NOT EXISTS replacement_candidates (
  id VARCHAR(40) PRIMARY KEY,
  replacement_request_id VARCHAR(40) NOT NULL,
  candidate_user_id VARCHAR(40) NOT NULL,
  compatibility_score DECIMAL(5,2) NOT NULL,
  invitation_status ENUM('Invited', 'Accepted', 'Rejected', 'Expired') DEFAULT 'Invited',
  responded_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (replacement_request_id) REFERENCES replacement_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (candidate_user_id) REFERENCES users(id),
  UNIQUE KEY uq_rep_candidate (replacement_request_id, candidate_user_id)
);

-- 21. replacement_approvals
CREATE TABLE IF NOT EXISTS replacement_approvals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  replacement_request_id VARCHAR(40) NOT NULL,
  approver_id VARCHAR(40) NOT NULL,
  approver_role ENUM('Admin', 'RemainingTenant', 'PropertyManager') NOT NULL,
  decision ENUM('Approved', 'Rejected') NOT NULL,
  notes TEXT NULL,
  decided_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (replacement_request_id) REFERENCES replacement_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (approver_id) REFERENCES users(id)
);

-- 22. replacement_confirmations
CREATE TABLE IF NOT EXISTS replacement_confirmations (
  id VARCHAR(40) PRIMARY KEY,
  replacement_request_id VARCHAR(40) NOT NULL UNIQUE,
  old_user_id VARCHAR(40) NOT NULL,
  new_user_id VARCHAR(40) NOT NULL,
  new_booking_id VARCHAR(40) NOT NULL,
  new_membership_id VARCHAR(40) NOT NULL,
  rent_adjustment_amount DECIMAL(10,2) DEFAULT 0,
  payment_id VARCHAR(40) NULL,
  confirmed_at DATETIME NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (replacement_request_id) REFERENCES replacement_requests(id)
);

-- 23. payments
CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  booking_id VARCHAR(40) NULL,
  replacement_request_id VARCHAR(40) NULL,
  payment_purpose ENUM('BookingDeposit', 'MonthlyRent', 'ReplacementFee', 'Settlement') NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'INR',
  gateway_order_id VARCHAR(100) NULL UNIQUE,
  gateway_payment_id VARCHAR(100) NULL UNIQUE,
  gateway_signature VARCHAR(255) NULL,
  idempotency_key VARCHAR(100) NULL UNIQUE,
  status ENUM('Created', 'Pending', 'Paid', 'Failed', 'Refunded') DEFAULT 'Created',
  paid_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 24. refunds
CREATE TABLE IF NOT EXISTS refunds (
  id VARCHAR(40) PRIMARY KEY,
  payment_id VARCHAR(40) NOT NULL,
  user_id VARCHAR(40) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  reason TEXT NULL,
  status ENUM('Requested', 'Approved', 'Processed', 'Rejected') DEFAULT 'Requested',
  processed_by VARCHAR(40) NULL,
  processed_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (payment_id) REFERENCES payments(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 25. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NULL,
  target_role ENUM('user', 'admin', 'superadmin') DEFAULT 'user',
  category VARCHAR(60) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  action_tab VARCHAR(80) NULL,
  event_key VARCHAR(150) NULL UNIQUE,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_notif_user (user_id, is_read, created_at)
);

-- 26. reviews
CREATE TABLE IF NOT EXISTS reviews (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  room_id VARCHAR(40) NOT NULL,
  booking_id VARCHAR(40) NOT NULL UNIQUE,
  cleanliness_rating TINYINT NOT NULL,
  communication_rating TINYINT NOT NULL,
  responsibility_rating TINYINT NOT NULL,
  overall_rating TINYINT NOT NULL,
  written_feedback TEXT NOT NULL,
  moderation_status ENUM('Approved', 'Reported', 'Removed') DEFAULT 'Approved',
  report_reason TEXT NULL,
  moderated_by VARCHAR(40) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (room_id) REFERENCES rooms(id),
  FOREIGN KEY (booking_id) REFERENCES bookings(id)
);

-- 27. complaints
CREATE TABLE IF NOT EXISTS complaints (
  id VARCHAR(40) PRIMARY KEY,
  reporter_id VARCHAR(40) NOT NULL,
  reported_user_id VARCHAR(40) NULL,
  room_id VARCHAR(40) NULL,
  category VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  status ENUM('Open', 'Investigating', 'Resolved', 'Dismissed') DEFAULT 'Open',
  resolution_notes TEXT NULL,
  resolved_by VARCHAR(40) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (reporter_id) REFERENCES users(id)
);

-- 28. blocked_users
CREATE TABLE IF NOT EXISTS blocked_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  blocker_id VARCHAR(40) NOT NULL,
  blocked_id VARCHAR(40) NOT NULL,
  reason VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (blocker_id) REFERENCES users(id),
  FOREIGN KEY (blocked_id) REFERENCES users(id),
  UNIQUE KEY uq_block_pair (blocker_id, blocked_id)
);

-- 29. appeals
CREATE TABLE IF NOT EXISTS appeals (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  reason VARCHAR(150) NOT NULL,
  details TEXT NOT NULL,
  status ENUM('Pending Review', 'Approved', 'Rejected') DEFAULT 'Pending Review',
  admin_notes TEXT NULL,
  reviewed_by VARCHAR(40) NULL,
  reviewed_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 30. admin_actions
CREATE TABLE IF NOT EXISTS admin_actions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  admin_id VARCHAR(40) NOT NULL,
  action_type VARCHAR(100) NOT NULL,
  target_type VARCHAR(60) NOT NULL,
  target_id VARCHAR(60) NOT NULL,
  details TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (admin_id) REFERENCES users(id)
);

-- 31. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor_id VARCHAR(40) NULL,
  actor_role VARCHAR(40) NULL,
  action VARCHAR(150) NOT NULL,
  target VARCHAR(150) NULL,
  details TEXT NULL,
  ip_address VARCHAR(64) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 32. emergency_requests
CREATE TABLE IF NOT EXISTS emergency_requests (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  booking_id VARCHAR(40) NOT NULL,
  room_id VARCHAR(40) NOT NULL,
  emergency_reason VARCHAR(120) NOT NULL,
  expected_leaving_date DATE NOT NULL,
  additional_details TEXT NULL,
  supporting_doc_id VARCHAR(40) NULL,
  status ENUM('Pending Emergency Admin Review', 'Approved', 'Rejected', 'Completed') DEFAULT 'Pending Emergency Admin Review',
  admin_notes TEXT NULL,
  reviewed_by VARCHAR(40) NULL,
  reviewed_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (room_id) REFERENCES rooms(id)
);

-- 33. DPDP Consents & Data Requests
CREATE TABLE IF NOT EXISTS user_consents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  purpose_id VARCHAR(80) NOT NULL,
  policy_version VARCHAR(40) NOT NULL,
  granted BOOLEAN NOT NULL,
  granted_at DATETIME NULL,
  withdrawn_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_user_purpose (user_id, purpose_id)
);

CREATE TABLE IF NOT EXISTS data_requests (
  id VARCHAR(40) PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  request_type ENUM('Data Access', 'Data Correction', 'Account & Data Deletion') NOT NULL,
  details TEXT NULL,
  status ENUM('Ready for Download', 'Pending Compliance Review', 'Completed') DEFAULT 'Pending Compliance Review',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Seed default roles
INSERT IGNORE INTO roles (id, name, description, permissions_json) VALUES
  (1, 'user', 'Registered resident / student user', JSON_ARRAY('profile', 'rooms', 'bookings', 'roommates', 'chat', 'replacements', 'reviews')),
  (2, 'admin', 'Platform administrator', JSON_ARRAY('users', 'verifications', 'rooms', 'bookings', 'replacements', 'checkout', 'reviews', 'complaints', 'security')),
  (3, 'superadmin', 'Super administrator with full RBAC control', JSON_ARRAY('*'));
