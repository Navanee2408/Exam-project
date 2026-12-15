import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function signAuthToken({ userId, email, role }, secretOverride = null, expiresInOverride = null) {
  const secret = secretOverride || env.jwtSecret;
  if (!secret) {
    throw new ApiError(500, 'Server authentication secret (JWT_SECRET) is not configured.');
  }

  return jwt.sign(
    {
      sub: String(userId),
      email,
      role,
    },
    secret,
    { expiresIn: expiresInOverride || env.jwtExpiresIn || '12h' }
  );
}

export function verifyAuthToken(token, secretOverride = null) {
  const secret = secretOverride || env.jwtSecret;
  if (!secret) {
    throw new ApiError(500, 'Server authentication secret (JWT_SECRET) is not configured.');
  }
  return jwt.verify(token, secret);
}
