import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import authRoutes from './routes/authRoutes.js';
import metaRoutes from './routes/metaRoutes.js';
import providerRoutes from './routes/providerRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import walletRoutes from './routes/walletRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { errorHandler, notFound } from './middleware/errorMiddleware.js';
import { parseCookieToken } from './middleware/authMiddleware.js';
import { sanitizeInputs } from './middleware/validateMiddleware.js';
import { UPLOADS_DIR } from './middleware/uploadMiddleware.js';
import { getJwtSecret } from './utils/jwtSecret.js';
import { setIO } from './utils/socketEmitter.js';
import User from './model/User.js';
import { connectDB } from './config/db.js';

function getAllowedOrigins() {
  const fromList = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const clientUrl = process.env.CLIENT_URL?.trim();
  if (clientUrl) fromList.push(clientUrl);
  return new Set(fromList);
}

function isOriginAllowed(origin) {
  if (!origin) return true;
  const allowSet = getAllowedOrigins();
  if (allowSet.has(origin)) return true;

  if (process.env.NODE_ENV !== 'production') {
    try {
      const parsed = new URL(origin);
      if (
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname.endsWith('.run.app')
      ) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export function createBackendApp({ mountApiFallback = true } = {}) {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (isOriginAllowed(origin)) {
          return cb(null, true);
        }
        return cb(new Error('Origin not allowed by CORS policy.'));
      },
      credentials: true,
    })
  );

  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: process.env.NODE_ENV === 'test' ? 1000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many requests, please try again shortly.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: process.env.NODE_ENV === 'test' ? 200 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many authentication attempts. Please wait 15 minutes.' },
  });

  app.use('/api', generalLimiter);
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);
  app.use('/api/auth/register-provider', authLimiter);
  app.use('/api/auth/register-admin', authLimiter);

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(sanitizeInputs);

  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'sahulat-api' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/meta', metaRoutes);
  app.use('/api/providers', providerRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/wallet', walletRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/admin', adminRoutes);

  if (mountApiFallback) {
    app.use('/api', notFound);
  }
  app.use(errorHandler);

  return app;
}

export function attachSocketIO(httpServer) {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, cb) => {
        if (isOriginAllowed(origin)) {
          return cb(null, true);
        }
        return cb(new Error('Origin not allowed by Socket.IO CORS policy.'));
      },
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const authToken =
        socket.handshake.auth?.token ||
        parseCookieToken(socket.handshake.headers?.cookie);

      if (!authToken) {
        return next(new Error('Unauthorized: missing socket authentication token.'));
      }

      const decoded = jwt.verify(authToken, getJwtSecret());
      const user = await User.findById(decoded.id).select(
        '_id name role email isBlocked isVerified verificationStatus category'
      );
      if (!user) {
        return next(new Error('Unauthorized: user account not found.'));
      }
      if (user.isBlocked) {
        return next(new Error('Forbidden: account has been blocked.'));
      }

      socket.user = user;
      next();
    } catch {
      next(new Error('Unauthorized: invalid socket authentication token.'));
    }
  });

  io.on('connection', (socket) => {
    const userRoom = `user:${String(socket.user._id)}`;
    socket.join(userRoom);

    if (
      socket.user.role === 'Provider' &&
      socket.user.verificationStatus === 'Approved' &&
      socket.user.isVerified &&
      socket.user.category
    ) {
      socket.join(`providers:${socket.user.category}`);
    }

    if (socket.user.role === 'Admin') {
      socket.join('admins');
    }

    socket.emit('socket:connected', {
      userId: String(socket.user._id),
      role: socket.user.role,
    });
  });

  setIO(io);
  return io;
}

const vercelApp = createBackendApp({ mountApiFallback: true });
let databaseConnection;

export default async function vercelHandler(req, res) {
  getJwtSecret();
  if (!databaseConnection) {
    databaseConnection = connectDB().catch((error) => {
      databaseConnection = undefined;
      throw error;
    });
  }
  await databaseConnection;
  return vercelApp(req, res);
}
