-- ============================================================================
-- Cozykin Stays – Oracle PL/SQL Triggers & Stored Procedures
-- Run in SQL*Plus: @migrations/002_plsql_triggers_and_procs.sql
-- ============================================================================

-- Automatic updated_at triggers for key tables
CREATE OR REPLACE TRIGGER trg_users_upd
BEFORE UPDATE ON users FOR EACH ROW
BEGIN :NEW.updated_at := CURRENT_TIMESTAMP; END;
/

CREATE OR REPLACE TRIGGER trg_rooms_upd
BEFORE UPDATE ON rooms FOR EACH ROW
BEGIN :NEW.updated_at := CURRENT_TIMESTAMP; END;
/

CREATE OR REPLACE TRIGGER trg_bookings_upd
BEFORE UPDATE ON bookings FOR EACH ROW
BEGIN :NEW.updated_at := CURRENT_TIMESTAMP; END;
/

CREATE OR REPLACE TRIGGER trg_memberships_upd
BEFORE UPDATE ON room_memberships FOR EACH ROW
BEGIN :NEW.updated_at := CURRENT_TIMESTAMP; END;
/

CREATE OR REPLACE TRIGGER trg_replacements_upd
BEFORE UPDATE ON replacement_requests FOR EACH ROW
BEGIN :NEW.updated_at := CURRENT_TIMESTAMP; END;
/

-- PL/SQL Procedure: Invalidate expired OTP records cleanly
CREATE OR REPLACE PROCEDURE sp_invalidate_expired_otps AS
BEGIN
  UPDATE otp_verifications
  SET invalidated = 1
  WHERE invalidated = 0
    AND verified_at IS NULL
    AND expires_at < CURRENT_TIMESTAMP;
  COMMIT;
END;
/

-- PL/SQL Procedure: Atomic room bed check
CREATE OR REPLACE PROCEDURE sp_check_room_availability (
  p_room_id IN VARCHAR2,
  p_available_beds OUT NUMBER,
  p_status OUT VARCHAR2
) AS
BEGIN
  SELECT available_beds, availability_status
  INTO p_available_beds, p_status
  FROM rooms
  WHERE id = p_room_id;
EXCEPTION
  WHEN NO_DATA_FOUND THEN
    p_available_beds := 0;
    p_status := 'NotFound';
END;
/
