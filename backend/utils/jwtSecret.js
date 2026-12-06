import crypto from 'crypto';

let ephemeralSecret = null;

export function getJwtSecret() {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) {
    if (process.env.NODE_ENV === 'production' && configured.length < 32) {
      throw new Error(
        'FATAL: JWT_SECRET must be at least 32 characters long in production.'
      );
    }
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'FATAL: JWT_SECRET environment variable is required in production.'
    );
  }

  if (!ephemeralSecret) {
    console.warn(
      '⚠️  WARNING: JWT_SECRET is not set. Using ephemeral in-memory secret for development; tokens will invalidate on restart.'
    );
    ephemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralSecret;
}

export function getJwtExpiresIn() {
  return process.env.JWT_EXPIRES_IN?.trim() || '7d';
}
