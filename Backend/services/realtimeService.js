import { Server } from 'socket.io';
import cookieParser from 'cookie-parser';
import { authenticate } from '../middleware/authMiddleware.js';
import { env } from '../config/environment.js';
import { query } from '../config/database.js';
import { setSocketIo } from './notificationService.js';

let active;

export function disconnectSessions(userId, { only, except } = {}) {
  if (!active) return;
  for (const socket of active.sockets.sockets.values()) {
    if (userId && socket.user.id !== userId) continue;
    if (only && socket.user.sessionId !== only) continue;
    if (except && socket.user.sessionId === except) continue;
    socket.disconnect(true);
  }
}

export function endConversation(first, second) {
  active?.to('user:' + first).emit('chat:blocked', { partnerId: second });
  active?.to('user:' + second).emit('chat:blocked', { partnerId: first });
}

export function attachRealtime(server) {
  const origins = [env.frontendUrl];
  if (env.nodeEnv === 'development') origins.push('http://localhost:8081');
  const io = new Server(server, { cors: { origin: origins, credentials: true } });
  active = io;
  setSocketIo(io);
  io.use((socket, next) => {
    const req = socket.request;
    if (req.headers.origin && !origins.includes(req.headers.origin))
      return next(Error('Invalid origin.'));
    cookieParser()(req, {}, () => {
      if (socket.handshake.auth?.token)
        req.headers.authorization = 'Bearer ' + socket.handshake.auth.token;
      authenticate(
        req,
        { status: () => ({ json: () => next(Error('Authentication required.')) }) },
        () => {
          if (!req.user.sessionId) return next(Error('Session required.'));
          socket.user = req.user;
          next();
        }
      );
    });
  });
  io.on('connection', (socket) => {
    const { id, role, sessionId } = socket.user;
    socket.join('user:' + id);
    socket.join('role:' + role);
    async function partner(matchId) {
      if (typeof matchId !== 'string') return;
      const [row] = await query(
        `SELECT m.user_one_id, m.user_two_id FROM roommate_matches m
        JOIN users a ON a.id=m.user_one_id JOIN users b ON b.id=m.user_two_id
        WHERE m.id=:1 AND m.status='Active' AND (m.user_one_id=:2 OR m.user_two_id=:3)
        AND a.account_status='Active' AND b.account_status='Active'
        AND EXISTS (SELECT 1 FROM user_sessions WHERE id=:4 AND user_id=:5 AND is_active=1 AND expires_at>CURRENT_TIMESTAMP)`,
        [matchId, id, id, sessionId, id]
      ).catch(() => []);
      return row && (row.user_one_id === id ? row.user_two_id : row.user_one_id);
    }
    socket.on('chat:join', async (matchId, ack) => {
      const allowed = Boolean(await partner(matchId));
      if (allowed) socket.join('match:' + matchId);
      if (typeof ack === 'function') ack(allowed);
    });
    for (const event of ['chat:message', 'webrtc:signal']) {
      socket.on(event, async (payload, ack) => {
        const matchId = payload?.matchId;
        const other = await partner(matchId);
        if (other)
          socket.to('user:' + other).emit(event, {
            matchId,
            fromUserId: id,
            signal: event === 'webrtc:signal' ? payload.signal : undefined,
          });
        if (typeof ack === 'function') ack(Boolean(other));
      });
    }
  });
  return io;
}
