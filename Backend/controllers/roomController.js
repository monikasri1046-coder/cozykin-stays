import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { recordAdminAction } from '../services/auditService.js';

export async function listRooms(req, res) {
  const { location, maxRent, roomType, acAvailable, onlyAvailable } = req.query;
  const conditions = ["r.availability_status != 'Inactive'"];
  const params = [];

  if (location) {
    conditions.push('r.location LIKE ?');
    params.push(`%${location}%`);
  }
  if (maxRent) {
    conditions.push('r.monthly_rent <= ?');
    params.push(Number(maxRent));
  }
  if (roomType) {
    conditions.push('r.room_type = ?');
    params.push(roomType);
  }
  if (acAvailable !== undefined) {
    conditions.push('r.ac_available = ?');
    params.push(acAvailable === 'true' ? 1 : 0);
  }
  if (onlyAvailable === 'true') {
    conditions.push('r.available_beds > 0');
  }

  const rooms = await query(
    `SELECT r.*,
            (SELECT image_url FROM room_images ri WHERE ri.room_id = r.id ORDER BY ri.is_primary DESC, ri.id ASC LIMIT 1) AS primary_image
     FROM rooms r
     WHERE ${conditions.join(' AND ')}
     ORDER BY r.created_at DESC`,
    params
  );

  return sendSuccess(res, 200, 'Rooms retrieved.', rooms);
}

export async function getRoomDetails(req, res) {
  const { roomId } = req.params;
  const rooms = await query('SELECT * FROM rooms WHERE id = ? LIMIT 1', [roomId]);
  if (rooms.length === 0) throw new AppError(404, 'Room not found.');

  const [images, amenities, occupants] = await Promise.all([
    query('SELECT id, image_url, is_primary FROM room_images WHERE room_id = ?', [roomId]),
    query('SELECT amenity_name FROM room_amenities WHERE room_id = ?', [roomId]),
    query(
      `SELECT rm.bed_number, rm.joined_at, u.full_name, u.user_category
       FROM room_memberships rm
       JOIN users u ON rm.user_id = u.id
       WHERE rm.room_id = ? AND rm.status IN ('Active', 'LeavingPending')`,
      [roomId]
    ),
  ]);

  return sendSuccess(res, 200, 'Room details retrieved.', {
    ...rooms[0],
    images,
    amenities: amenities.map((a) => a.amenity_name),
    currentOccupants: occupants,
  });
}

export async function checkRoomAvailability(req, res) {
  const { roomId } = req.params;
  const rows = await query(
    'SELECT id, room_number, total_beds, available_beds, availability_status, expected_availability_date FROM rooms WHERE id = ? LIMIT 1',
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
  const roomId = `RM-${uuidv4().slice(0, 8).toUpperCase()}`;

  await withTransaction(async (conn) => {
    await conn.execute(
      `INSERT INTO rooms (
         id, room_number, room_name, location, address, monthly_rent, security_deposit,
         electricity_charges, water_charges, internet_charges, room_type, total_beds, available_beds,
         bathroom_type, ac_available, description, house_rules, owner_info, availability_status, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Available', ?)`,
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
        r.acAvailable !== false,
        r.description || null,
        r.houseRules || null,
        r.ownerInfo || null,
        req.user.id,
      ]
    );

    if (Array.isArray(r.amenities)) {
      for (const amenity of r.amenities) {
        await conn.execute('INSERT INTO room_amenities (room_id, amenity_name) VALUES (?, ?)', [roomId, amenity]);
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
  await query(
    `UPDATE rooms
     SET room_name = COALESCE(?, room_name),
         location = COALESCE(?, location),
         monthly_rent = COALESCE(?, monthly_rent),
         security_deposit = COALESCE(?, security_deposit),
         available_beds = COALESCE(?, available_beds),
         availability_status = COALESCE(?, availability_status),
         description = COALESCE(?, description)
     WHERE id = ?`,
    [
      r.roomName || null,
      r.location || null,
      r.monthlyRent ?? null,
      r.securityDeposit ?? null,
      r.availableBeds ?? null,
      r.availabilityStatus || null,
      r.description ?? null,
      roomId,
    ]
  );
  return sendSuccess(res, 200, 'Room updated successfully.');
}

export async function uploadRoomImages(req, res) {
  const { roomId } = req.params;
  const files = req.files || [];
  if (files.length === 0) throw new AppError(400, 'At least one room image is required.');

  const urls = [];
  for (let i = 0; i < files.length; i += 1) {
    const url = `/uploads/public/${files[i].filename}`;
    await query('INSERT INTO room_images (room_id, image_url, is_primary) VALUES (?, ?, ?)', [roomId, url, i === 0]);
    urls.push(url);
  }
  return sendSuccess(res, 201, 'Room images uploaded.', { urls });
}

export async function deactivateRoom(req, res) {
  const { roomId } = req.params;
  await query("UPDATE rooms SET availability_status = 'Inactive' WHERE id = ?", [roomId]);
  return sendSuccess(res, 200, 'Room deactivated.');
}
