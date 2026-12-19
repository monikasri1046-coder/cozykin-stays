import { privateContacts } from '../utils/contactAccess.js';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { query, executeWrite } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

export const contactSchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(191),
  phone: z.string().trim().max(30).optional(),
  subject: z.string().trim().min(1).max(150),
  message: z.string().trim().min(1).max(4000),
});

export async function contact(req, res) {
  const { name, email, phone, subject, message } = req.validatedBody;
  await query(
    'INSERT INTO contact_messages (id,full_name,email,phone,subject,message) VALUES (:1,:2,:3,:4,:5,:6)',
    [randomUUID(), name, email, phone || null, subject, message]
  );
  return sendSuccess(res, 201, 'Message received.');
}

export async function inbox(req, res) {
  const rows = await query('SELECT * FROM contact_messages ORDER BY created_at DESC');
  return sendSuccess(res, 200, 'Messages retrieved.', privateContacts(req.user, rows));
}

export async function resolveContact(req, res) {
  const count = await executeWrite(
    "UPDATE contact_messages SET status='Resolved' WHERE id=:1 AND status='Open'",
    [req.params.id]
  );
  if (!count) throw new AppError(409, 'Message missing or already resolved.');
  return sendSuccess(res, 200, 'Message resolved.');
}

export async function listLeave(req, res) {
  const own = !req.path.startsWith('/admin/');
  const rows = await query(
    `SELECT l.*, u.full_name FROM leave_requests l JOIN users u ON l.user_id=u.id
    ${own ? 'WHERE l.user_id=:1' : ''} ORDER BY l.created_at DESC`,
    own ? [req.user.id] : []
  );
  return sendSuccess(res, 200, 'Notices retrieved.', rows);
}

export const leaveSchema = z.object({
  bookingId: z.string().min(1),
  leavingDate: z.string().date(),
  reason: z.string().trim().min(1).max(500),
});

export async function requestLeave(req, res) {
  const { bookingId, leavingDate, reason } = req.validatedBody;
  const id = randomUUID();
  const count = await executeWrite(
    `INSERT INTO leave_requests (id,booking_id,user_id,leaving_date,reason)
    SELECT :1, booking_id, user_id, TO_DATE(:2,'YYYY-MM-DD'), :3 FROM room_memberships
    WHERE booking_id=:4 AND user_id=:5 AND status='Active' AND TO_DATE(:6,'YYYY-MM-DD') >= TRUNC(SYSDATE)`,
    [id, leavingDate, reason, bookingId, req.user.id, leavingDate]
  );
  if (!count) throw new AppError(400, 'Select an active stay and a valid departure date.');
  return sendSuccess(res, 201, 'Notice submitted.', { id });
}

export async function changeLeave(req, res) {
  const { reason, status } = req.body;
  const count =
    status === 'Withdrawn'
      ? await executeWrite(
          `UPDATE leave_requests SET status='Withdrawn'
        WHERE id=:1 AND user_id=:2 AND status IN ('Pending','More information')`,
          [req.params.id, req.user.id]
        )
      : typeof reason === 'string' &&
        reason.trim() &&
        reason.length <= 500 &&
        (await executeWrite(
          `UPDATE leave_requests SET reason=:1,status='Pending'
        WHERE id=:2 AND user_id=:3 AND status='More information'`,
          [reason, req.params.id, req.user.id]
        ));
  if (!count) throw new AppError(409, 'Cannot update this notice.');
  return sendSuccess(res, 200, 'Notice updated.');
}

export async function reviewLeave(req, res) {
  const { status, notes } = req.body;
  if (
    !['Approved', 'Rejected', 'More information'].includes(status) ||
    typeof notes !== 'string' ||
    !notes.trim() ||
    notes.length > 500
  )
    throw new AppError(400, 'Provide a decision and notes.');
  const count = await executeWrite(
    `UPDATE leave_requests SET status=:1,notes=:2,reviewed_by=:3
    WHERE id=:4 AND status='Pending'`,
    [status, notes, req.user.id, req.params.id]
  );
  if (!count) throw new AppError(409, 'Notice no longer pending.');
  return sendSuccess(res, 200, 'Decision saved.');
}
