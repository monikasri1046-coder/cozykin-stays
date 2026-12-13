-- Additive Oracle schema for public contact messages and regular leave notices.
CREATE TABLE contact_messages (
  id VARCHAR2(40) PRIMARY KEY,
  full_name VARCHAR2(150) NOT NULL,
  email VARCHAR2(191) NOT NULL,
  phone VARCHAR2(30),
  subject VARCHAR2(150) NOT NULL,
  message CLOB NOT NULL,
  status VARCHAR2(16) DEFAULT 'Open' NOT NULL CHECK (status IN ('Open','Resolved')),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE leave_requests (
  id VARCHAR2(40) PRIMARY KEY,
  booking_id VARCHAR2(40) NOT NULL REFERENCES bookings(id),
  user_id VARCHAR2(40) NOT NULL REFERENCES users(id),
  leaving_date DATE NOT NULL,
  reason VARCHAR2(500) NOT NULL,
  status VARCHAR2(30) DEFAULT 'Pending' NOT NULL CHECK (status IN ('Pending','More information','Approved','Rejected','Withdrawn')),
  notes VARCHAR2(500),
  reviewed_by VARCHAR2(40) REFERENCES users(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE UNIQUE INDEX uq_leave_pending ON leave_requests
  (CASE WHEN status IN ('Pending','More information') THEN booking_id END);
