import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import User from '../model/User.js';
import { getJwtExpiresIn, getJwtSecret } from '../utils/jwtSecret.js';

function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role },
    getJwtSecret(),
    { expiresIn: getJwtExpiresIn() }
  );
}

function setAuthCookie(req, res, token) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const cookieParts = [
    `sahulat_token=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];

  if (isHttps) {
    cookieParts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    cookieParts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

function clearAuthCookie(req, res) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const cookieParts = ['sahulat_token=', 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    cookieParts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    cookieParts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

export function serializeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    area: user.area,
    areasServed: user.areasServed || [],
    phone: user.phone,
    walletBalance: user.walletBalance,
    isBlocked: Boolean(user.isBlocked),
    isVerified: user.isVerified,
    verificationStatus: user.verificationStatus,
    verificationNote: user.verificationNote,
    documents: user.documents || [],
    category: user.category || '',
    bio: user.bio || '',
    ratingAverage: user.ratingAverage || 0,
    ratingCount: user.ratingCount || 0,
    availability: user.availability || {
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      startTime: '00:00',
      endTime: '23:59',
      isAcceptingBookings: true,
    },
    createdAt: user.createdAt,
  };
}

function verifyAdminInviteCode(submittedCode) {
  const expected = process.env.ADMIN_INVITE_CODE?.trim();
  if (!expected) {
    return { ok: false, reason: 'ADMIN_INVITE_CODE is not configured on the server.' };
  }
  if (typeof submittedCode !== 'string' || !submittedCode.trim()) {
    return { ok: false, reason: 'Admin invite code is required.' };
  }

  const hashA = crypto.createHash('sha256').update(expected).digest();
  const hashB = crypto.createHash('sha256').update(submittedCode.trim()).digest();

  if (!crypto.timingSafeEqual(hashA, hashB)) {
    return { ok: false, reason: 'Invalid Admin invite code.' };
  }

  return { ok: true };
}

// Normal registration: strictly creates Customer; client cannot set role
export async function registerCustomer(req, res, next) {
  try {
    if (req.body.role && req.body.role !== 'Customer') {
      return res.status(403).json({
        message: 'Role cannot be chosen on standard registration.',
      });
    }

    const { name, email, password, area, phone } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: 'Customer',
      area: area?.trim() || '',
      phone: phone?.trim() || '',
      walletBalance: 10000,
      isVerified: true,
      verificationStatus: 'Approved',
    });

    const token = signToken(user);
    setAuthCookie(req, res, token);

    return res.status(201).json({
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
}

// Provider onboarding registration: forced role = 'Provider', starts Pending & unverified
export async function registerProvider(req, res, next) {
  try {
    const { name, email, password, area, areasServed, phone, category, bio } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const primaryArea = area?.trim() || (Array.isArray(areasServed) && areasServed[0]) || '';
    const served = Array.isArray(areasServed) && areasServed.length
      ? areasServed.map((a) => String(a).trim()).filter(Boolean)
      : primaryArea
      ? [primaryArea]
      : [];

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: 'Provider',
      area: primaryArea,
      areasServed: served,
      phone: phone?.trim() || '',
      category: category.trim(),
      bio: bio?.trim() || '',
      walletBalance: 0,
      isVerified: false,
      verificationStatus: 'Pending',
    });

    const token = signToken(user);
    setAuthCookie(req, res, token);

    return res.status(201).json({
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
}

// Admin registration: strictly requires valid server ADMIN_INVITE_CODE
export async function registerAdmin(req, res, next) {
  try {
    const { name, email, password, area, phone, adminInviteCode } = req.body;

    const inviteCheck = verifyAdminInviteCode(adminInviteCode);
    if (!inviteCheck.ok) {
      return res.status(403).json({ message: inviteCheck.reason });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: 'Admin',
      area: area?.trim() || 'HQ',
      phone: phone?.trim() || '',
      walletBalance: 0,
      isVerified: true,
      verificationStatus: 'Approved',
    });

    const token = signToken(user);
    setAuthCookie(req, res, token);

    return res.status(201).json({
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function loginUser(req, res, next) {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        message: 'Your account has been blocked by an administrator.',
      });
    }

    const token = signToken(user);
    setAuthCookie(req, res, token);

    return res.status(200).json({
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function logoutUser(req, res) {
  clearAuthCookie(req, res);
  return res.status(200).json({ message: 'Signed out successfully.' });
}

export async function getMe(req, res) {
  return res.status(200).json({
    token: req.token,
    user: serializeUser(req.user),
  });
}

export async function updateMyProfile(req, res, next) {
  try {
    const { name, phone, area } = req.body;
    const updates = {};
    if (typeof name === 'string' && name.trim()) updates.name = name.trim();
    if (typeof phone === 'string') updates.phone = phone.trim();
    if (typeof area === 'string' && area.trim()) updates.area = area.trim();

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    ).select('-password');

    return res.status(200).json({ user: serializeUser(updated) });
  } catch (error) {
    next(error);
  }
}
