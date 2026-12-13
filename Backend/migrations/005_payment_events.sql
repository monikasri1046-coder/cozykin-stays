-- Retain references and outcomes, never the provider payload or its signature.
CREATE TABLE payment_events (
  event_id VARCHAR2(200) PRIMARY KEY,
  event_kind VARCHAR2(60) NOT NULL,
  provider_id VARCHAR2(100) NOT NULL,
  payment_id VARCHAR2(40) REFERENCES payments(id),
  refund_id VARCHAR2(40) REFERENCES refunds(id),
  outcome VARCHAR2(40) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX idx_payment_events_review ON payment_events(outcome, created_at);

CREATE TABLE refund_dispatches (
  refund_id VARCHAR2(40) PRIMARY KEY REFERENCES refunds(id),
  gateway_refund_id VARCHAR2(100) UNIQUE,
  requested_by VARCHAR2(40) NOT NULL REFERENCES users(id),
  state VARCHAR2(20) NOT NULL CHECK (state IN ('Sending','Retry','Pending','Processed','Failed')),
  attempts NUMBER DEFAULT 1 NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
