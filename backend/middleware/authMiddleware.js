import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../model/User.js';
import Booking from '../model/Booking.js';
import { getJwtSecret } from '../utils/jwtSecret.js';

export function parseCookieToken(cookieHeader = '') {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === 'sahulat_token') {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function protect(req, res, next) {
  try {
    let token = null;
    let authSource = null;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
      authSource = 'bearer';
    } else {
      token = parseCookieToken(req.headers.cookie);
      authSource = 'cookie';
    }

    if (!token) {
      return res.status(401).json({ message: 'Authentication required. Please sign in.' });
    }

    // CSRF guard for cookie-only mutating requests
    if (authSource === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      let originMatchesHost = false;
      if (origin && host) {
        try {
          originMatchesHost = new URL(origin).host === host;
        } catch {
          originMatchesHost = false;
        }
      }
      if (!hasCustomHeader && !originMatchesHost) {
        return res.status(403).json({ message: 'Cross-site request validation failed.' });
      }
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({ message: 'Account no longer exists.' });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        message: 'Your account has been blocked by an administrator.',
      });
    }

    req.user = user;
    req.token = token;
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired session token.' });
  }
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}

export async function ownsBooking(req, res, next) {
  try {
    const id = req.params.id || req.params.bookingId || req.body?.bookingId;
    if (!id || !mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid booking identifier.' });
    }

    const booking = await Booking.findById(id)
      .populate('customer', 'name email area phone')
      .populate('provider', 'name email area phone isVerified verificationStatus category')
      .populate('service', 'name title category description minPrice maxPrice durationMinutes');

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const userId = String(req.user._id);
    if (req.user.role === 'Admin') {
      req.booking = booking;
      return next();
    }

    if (req.user.role === 'Customer') {
      if (String(booking.customer?._id || booking.customer) !== userId) {
        return res.status(403).json({ message: 'You do not own this booking.' });
      }
      req.booking = booking;
      return next();
    }

    if (req.user.role === 'Provider') {
      const assignedProviderId = booking.provider
        ? String(booking.provider._id || booking.provider)
        : null;

      if (assignedProviderId === userId) {
        req.booking = booking;
        return next();
      }

      // Allow Approved providers to view or accept open matching requests in their category & areasServed
      const providerAreas = req.user.areasServed?.length
        ? req.user.areasServed
        : req.user.area
        ? [req.user.area]
        : [];
      const isMatchingOpenRequest =
        booking.isOpenRequest &&
        !assignedProviderId &&
        booking.status === 'Requested' &&
        req.user.verificationStatus === 'Approved' &&
        req.user.isVerified === true &&
        req.user.category === booking.category &&
        providerAreas.some(
          (a) => a.trim().toLowerCase() === String(booking.area || '').trim().toLowerCase()
        );

      if (isMatchingOpenRequest) {
        req.booking = booking;
        return next();
      }

      return res.status(403).json({
        message: 'You do not have permission to access this booking.',
      });
    }

    return res.status(403).json({ message: 'Access denied.' });
  } catch (error) {
    next(error);
  }
}
