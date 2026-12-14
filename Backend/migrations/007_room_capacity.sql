ALTER TABLE rooms ADD CONSTRAINT ck_rooms_capacity CHECK (
  total_beds >= 1 AND total_beds = TRUNC(total_beds)
  AND available_beds BETWEEN 0 AND total_beds
  AND available_beds = TRUNC(available_beds)
);
