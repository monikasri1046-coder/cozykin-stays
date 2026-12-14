import { query } from './config/database.js';
import { asyncHandler } from './utils/apiResponse.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import { env } from './config/environment.js';
import { generalApiLimiter } from './middleware/rateLimitMiddleware.js';
import { notFoundHandler, errorHandler } from './middleware/errorMiddleware.js';

import workflowRoutes from './routes/workflowRoutes.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import verificationRoutes from './routes/verificationRoutes.js';
import preferencesRoutes from './routes/preferencesRoutes.js';
import roomRoutes from './routes/roomRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import roommateRoutes from './routes/roommateRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import replacementRoutes from './routes/replacementRoutes.js';
import checkinCheckoutRoutes from './routes/checkinCheckoutRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import superAdminRoutes from './routes/superAdminRoutes.js';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin:
      env.nodeEnv === 'development' ? [env.frontendUrl, 'http://localhost:8081'] : env.frontendUrl,
    credentials: true,
  })
);
app.use(
  express.json({
    limit: '2mb',
    verify(req, _res, buffer) {
      if (req.path === '/api/payments/webhook') req.rawBody = buffer;
    },
  })
);
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use('/api', generalApiLimiter);

// Only serve non-sensitive public uploads (profile photos, room images, room condition photos).
// Private identity documents live in uploads/private_vault encrypted with AES-256-GCM and are streamed only via authorized endpoints.
app.use('/uploads/public', express.static(path.resolve(process.cwd(), 'uploads/public')));

app.get('/api/health', (_req, res) => {
  res.json({ success: true, message: 'Cozykin Stays API is healthy.', data: { env: env.nodeEnv } });
});

app.get(
  '/api/ready',
  asyncHandler(async (_req, res) => {
    await query('SELECT id FROM rooms WHERE 1=0');
    res.json({ success: true, data: { ready: true } });
  })
);

app.use('/api', workflowRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/profile', userRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/preferences', preferencesRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/roommates', roommateRoutes);
app.use('/api/matches', roommateRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/replacements', replacementRoutes);
app.use('/api/stay', checkinCheckoutRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/super-admin', superAdminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
