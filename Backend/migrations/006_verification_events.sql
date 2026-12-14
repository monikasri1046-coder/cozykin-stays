CREATE TABLE verification_events (
  event_id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id VARCHAR2(40) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id VARCHAR2(40) NOT NULL REFERENCES users(id),
  case_id VARCHAR2(40) NOT NULL,
  review_method VARCHAR2(24) NOT NULL CHECK (review_method IN ('Document','Alternative','Assisted')),
  stage VARCHAR2(30) NOT NULL CHECK (stage IN ('Submitted','Information requested','Verified','Rejected')),
  public_message VARCHAR2(1000 CHAR),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX idx_verification_latest ON verification_events(user_id, event_id);
