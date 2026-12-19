import { roomRule } from '../services/eligibility.js';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { recordAdminAction } from '../services/auditService.js';

export async function listRooms(req, res) {
  const { location, minRent, maxRent, roomType, acAvailable, onlyAvailable } = req.query;
  const conditions = ["r.availability_status != 'Inactive'"];
  const params = [];
  if (req.user?.role === 'user') {
    params.push(req.user.id);
    conditions.push(
      `EXISTS (SELECT 1 FROM users applicant WHERE applicant.id=:1 AND ${roomRule('r.id', 'applicant.gender')})`
    );
  }

  if (location) {
    params.push(`%${location}%`);
    conditions.push(`LOWER(r.location) LIKE LOWER(:${params.length})`);
  }
  for (const rent of [minRent, maxRent]) {
    if (
      rent !== undefined &&
      (typeof rent !== 'string' ||
        !/^\d+(\.\d{1,2})?$/.test(rent) ||
        !Number.isFinite(Number(rent)))
    ) {
      throw new AppError(400, 'Rent filters must be non-negative amounts.');
    }
  }
  if (minRent && maxRent && Number(minRent) > Number(maxRent)) {
    throw new AppError(400, 'Minimum rent exceeds maximum rent.');
  }
  if (minRent) {
    params.push(Number(minRent));
    conditions.push(`r.monthly_rent >= :${params.length}`);
  }
  if (maxRent) {
    params.push(Number(maxRent));
    conditions.push(`r.monthly_rent <= :${params.length}`);
  }
  if (roomType) {
    params.push(roomType);
    conditions.push(`r.room_type = :${params.length}`);
  }
  if (acAvailable !== undefined) {
    if (!['true', 'false'].includes(acAvailable)) throw new AppError(400, 'Invalid AC filter.');
    params.push(acAvailable === 'true' ? 1 : 0);
    conditions.push(`r.ac_available = :${params.length}`);
  }
  if (onlyAvailable === 'true') {
    conditions.push("r.available_beds > 0 AND r.availability_status = 'Available'");
  }

  const rooms = await query(
    `SELECT r.*,
            (SELECT image_url FROM room_images ri WHERE ri.room_id = r.id ORDER BY ri.is_primary DESC, ri.id ASC FETCH FIRST 1 ROWS ONLY) AS primary_image
     FROM rooms r
     WHERE ${conditions.join(' AND ')}
     ORDER BY r.created_at DESC`,
    params
  );

  return sendSuccess(
    res,
    200,
    'Rooms retrieved.',
    rooms.map(({ owner_info, created_by, ...room }) => room)
  );
}

export async function getRoomDetails(req, res) {
  const { roomId } = req.params;
  const rooms = await query(
    "SELECT * FROM rooms WHERE id = :1 AND availability_status <> 'Inactive' FETCH FIRST 1 ROWS ONLY",
    [roomId]
  );
  if (rooms.length === 0) throw new AppError(404, 'Room not found.');

  const [images, amenities] = await Promise.all([
    query('SELECT id, image_url, is_primary FROM room_images WHERE room_id = :1', [roomId]),
    query('SELECT amenity_name FROM room_amenities WHERE room_id = :1', [roomId]),
  ]);

  return sendSuccess(res, 200, 'Room details retrieved.', {
    ...rooms[0],
    images,
    amenities: amenities.map((a) => a.amenity_name),
    owner_info: undefined,
    created_by: undefined,
  });
}

export async function checkRoomAvailability(req, res) {
  const { roomId } = req.params;
  const rows = await query(
    'SELECT id, room_number, total_beds, available_beds, availability_status, expected_availability_date FROM rooms WHERE id = :1 FETCH FIRST 1 ROWS ONLY',
    [roomId]
  );
  if (rows.length === 0) throw new AppError(404, 'Room not found.');
  const room = rows[0];
  const isAvailable = room.availability_status === 'Available' && room.available_beds > 0;
  return sendSuccess(res, 200, 'Room availability checked.', {
    ...room,
    isAvailable,
  });
}

export async function createRoom(req, res) {
  const r = req.body;
  if (
    ['roomName', 'roomNumber', 'address', 'location', 'roomType'].some(
      (k) => typeof r[k] !== 'string' || !r[k].trim()
    ) ||
    !Number.isInteger(r.totalBeds) ||
    r.totalBeds < 1 ||
    !Number.isInteger(r.availableBeds ?? r.totalBeds) ||
    r.availableBeds < 0 ||
    r.availableBeds > r.totalBeds ||
    !Number.isFinite(r.monthlyRent) ||
    r.monthlyRent <= 0 ||
    !Number.isFinite(r.securityDeposit) ||
    r.securityDeposit < 0
  ) {
    throw new AppError(
      400,
      'Enter room details, positive rent, non-negative deposit and valid bed counts.'
    );
  }
  if (
    r.amenities !== undefined &&
    (!Array.isArray(r.amenities) ||
      r.amenities.length > 30 ||
      r.amenities.some((a) => typeof a !== 'string' || !a.trim() || a.length > 80))
  ) {
    throw new AppError(400, 'Provide up to 30 amenities of at most 80 characters each.');
  }
  const roomId = `RM-${uuidv4().slice(0, 8).toUpperCase()}`;

  await withTransaction(async (conn) => {
    await conn.execute(
      `INSERT INTO rooms (
         id, room_number, room_name, location, address, monthly_rent, security_deposit,
         electricity_charges, water_charges, internet_charges, room_type, total_beds, available_beds,
         bathroom_type, ac_available, description, house_rules, owner_info, availability_status, created_by
       ) VALUES (:1, :2, :3, :4, :5, :6, :7, :8, :9, :10, :11, :12, :13, :14, :15, :16, :17, :18, :19, :20)`,
      [
        roomId,
        r.roomNumber,
        r.roomName,
        r.location,
        r.address,
        Number(r.monthlyRent),
        Number(r.securityDeposit),
        Number(r.electricityCharges || 0),
        Number(r.waterCharges || 0),
        Number(r.internetCharges || 0),
        r.roomType,
        Number(r.totalBeds),
        Number(r.availableBeds ?? r.totalBeds),
        r.bathroomType || 'Attached',
        r.acAvailable !== false ? 1 : 0,
        r.description || null,
        r.houseRules || null,
        r.ownerInfo || null,
        r.availableBeds === 0 ? 'Fully Occupied' : 'Available',
        req.user.id,
      ]
    );

    if (Array.isArray(r.amenities)) {
      for (const amenity of r.amenities) {
        await conn.execute('INSERT INTO room_amenities (room_id, amenity_name) VALUES (:1, :2)', [
          roomId,
          amenity,
        ]);
      }
    }
  });

  await recordAdminAction({
    adminId: req.user.id,
    actionType: 'Create Room',
    targetType: 'rooms',
    targetId: roomId,
    details: `${r.roomName} (${r.location})`,
  });

  return sendSuccess(res, 201, 'Room listing created.', { id: roomId });
}

export async function updateRoom(req, res) {
  const { roomId } = req.params;
  const r = req.body;
  const changes = {
    roomName: 'room_name',
    location: 'location',
    monthlyRent: 'monthly_rent',
    securityDeposit: 'security_deposit',
    description: 'description',
    availableBeds: 'available_beds',
    availabilityStatus: 'availability_status',
    acAvailable: 'ac_available',
  };
  if (!r || !Object.keys(changes).some((k) => Object.hasOwn(r, k)))
    throw new AppError(400, 'No room changes supplied.');
  if (
    ['roomName', 'location'].some((k) => k in r && (typeof r[k] !== 'string' || !r[k].trim())) ||
    ('description' in r && typeof r.description !== 'string') ||
    ('acAvailable' in r && typeof r.acAvailable !== 'boolean') ||
    ('monthlyRent' in r && (!Number.isFinite(r.monthlyRent) || r.monthlyRent <= 0)) ||
    ('securityDeposit' in r && (!Number.isFinite(r.securityDeposit) || r.securityDeposit < 0)) ||
    ('availableBeds' in r && (!Number.isInteger(r.availableBeds) || r.availableBeds < 0)) ||
    ('availabilityStatus' in r &&
      !['Available', 'Fully Occupied', 'Maintenance'].includes(r.availabilityStatus))
  ) {
    throw new AppError(400, 'Invalid room details, pricing or availability.');
  }
  await withTransaction(async (conn) => {
    const [[room]] = await conn.execute(
      'SELECT total_beds,available_beds,availability_status FROM rooms WHERE id=:1 FOR UPDATE',
      [roomId]
    );
    if (!room || room.availability_status === 'Inactive')
      throw new AppError(404, 'Room not found.');
    const fields = { ...r };
    if ('acAvailable' in fields) fields.acAvailable = Number(fields.acAvailable);
    if ('availableBeds' in fields || 'availabilityStatus' in fields) {
      const beds = fields.availableBeds ?? room.available_beds;
      if (beds > room.total_beds) throw new AppError(400, 'Available beds exceed room capacity.');
      if (beds > room.available_beds) {
        const [[occupied]] = await conn.execute(
          "SELECT COUNT(*) AS total FROM bookings WHERE room_id=:1 AND status='Confirmed'",
          [roomId]
        );
        if (beds > room.total_beds - occupied.total)
          throw new AppError(409, 'Beds already reserved.');
      }
      const expected = beds === 0 ? 'Fully Occupied' : 'Available';
      fields.availabilityStatus ??=
        room.availability_status === 'Maintenance' ? 'Maintenance' : expected;
      if (!['Maintenance', expected].includes(fields.availabilityStatus)) {
        throw new AppError(400, 'Availability status conflicts with the available bed count.');
      }
    }
    const keys = Object.keys(changes).filter((k) => Object.hasOwn(fields, k));
    const assignments = keys.map((key, i) => changes[key] + '=:' + (i + 1));
    await conn.execute(
      'UPDATE rooms SET ' + assignments.join(',') + ' WHERE id=:' + (keys.length + 1),
      [...keys.map((key) => fields[key]), roomId]
    );
  });
  return sendSuccess(res, 200, 'Room updated successfully.');
}

export async function uploadRoomImages(req, res) {
  const { roomId } = req.params;
  const files = req.files || [];
  if (files.length === 0) throw new AppError(400, 'At least one room image is required.');

  const urls = files.map((file) => '/uploads/public/' + file.filename);
  await withTransaction(async (conn) => {
    const [records] = await conn.execute('SELECT id FROM rooms WHERE id=:1 FOR UPDATE', [roomId]);
    if (!records.length) throw new AppError(404, 'Room not found.');
    await conn.execute('UPDATE room_images SET is_primary=0 WHERE room_id=:1', [roomId]);
    for (const [index, url] of urls.entries()) {
      await conn.execute(
        'INSERT INTO room_images (room_id,image_url,is_primary) VALUES (:1,:2,:3)',
        [roomId, url, index === 0 ? 1 : 0]
      );
    }
  });
  return sendSuccess(res, 201, 'Room images uploaded.', { urls });
}

export async function deactivateRoom(req, res) {
  const { roomId } = req.params;
  await withTransaction(async (conn) => {
    const [rooms] = await conn.execute('SELECT id FROM rooms WHERE id=:1 FOR UPDATE', [roomId]);
    if (!rooms.length) throw new AppError(404, 'Room not found.');
    const [active] = await conn.execute(
      "SELECT id FROM bookings WHERE room_id=:1 AND status IN ('Confirmed','Pending','Payment Pending','Approved')",
      [roomId]
    );
    if (active.length)
      throw new AppError(409, 'Resolve active bookings before deactivating this room.');
    await conn.execute("UPDATE rooms SET availability_status = 'Inactive' WHERE id = :1", [roomId]);
  });
  return sendSuccess(res, 200, 'Room deactivated.');
}
