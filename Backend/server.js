import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import app from './app.js';
import { env } from './config/environment.js';
import { testConnection, query } from './config/database.js';
import { setSocketIo } from './services/notificationService.js';

const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: env.frontendUrl,
    credentials: true,
  },
});

setSocketIo(io);

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required for real-time connection.'));
    const decoded = jwt.verify(token, env.jwt.accessSecret);
    socket.user = { id: decoded.sub, role: decoded.role };
    next();
  } catch {
    next(new Error('Invalid socket authentication token.'));
  }
});

io.on('connection', (socket) => {
  socket.join(`user:${socket.user.id}`);
  socket.join(`role:${socket.user.role}`);

  socket.on('chat:join', async (matchId) => {
    const rows = await query(
      "SELECT id FROM roommate_matches WHERE id = ? AND status = 'Active' AND (user_one_id = ? OR user_two_id = ?) LIMIT 1",
      [matchId, socket.user.id, socket.user.id]
    ).catch(() => []);
    if (rows.length > 0) {
      socket.join(`match:${matchId}`);
    }
  });

  socket.on('chat:message', ({ matchId, message }) => {
    if (matchId && message) {
      socket.to(`match:${matchId}`).emit('chat:message', {
        ...message,
        senderId: socket.user.id,
      });
    }
  });

  socket.on('webrtc:signal', ({ matchId, signal }) => {
    if (matchId && signal) {
      socket.to(`match:${matchId}`).emit('webrtc:signal', {
        fromUserId: socket.user.id,
        signal,
      });
    }
  });
});

async function startServer() {
  try {
    await testConnection();
    console.log(`Connected to MySQL database (${env.db.database}).`);
  } catch (err) {
    console.warn(`MySQL connection warning: ${err.message}. Ensure MySQL is running and migrations are applied.`);
  }

  server.listen(env.port, () => {
    console.log(`Cozykin Stays backend running on http://localhost:${env.port}`);
  });
}

startServer();
