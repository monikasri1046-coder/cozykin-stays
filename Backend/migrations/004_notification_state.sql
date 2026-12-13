-- Each recipient owns their read and dismissal state, including shared admin alerts.
CREATE TABLE notification_state (
  user_id VARCHAR2(40) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notification_id VARCHAR2(40) NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  dismissed_at TIMESTAMP,
  CONSTRAINT pk_notification_state PRIMARY KEY (user_id, notification_id)
);

CREATE INDEX idx_notification_state_message ON notification_state(notification_id);
