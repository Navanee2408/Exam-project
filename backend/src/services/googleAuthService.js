import { OAuth2Client } from 'google-auth-library';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { signAuthToken } from './jwtService.js';

let cachedOAuthClient = null;
let cachedClientId = '';

function getOAuthClient(clientId) {
  if (!cachedOAuthClient || cachedClientId !== clientId) {
    cachedOAuthClient = new OAuth2Client(clientId);
    cachedClientId = clientId;
  }
  return cachedOAuthClient;
}

function computeInitials(name, email) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  if (parts.length === 1 && parts[0].length >= 2) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return String(email || 'ST').slice(0, 2).toUpperCase();
}

function deriveNameFromEmail(email) {
  const local = String(email || '').split('@')[0] || 'Student';
  const cleaned = local.split('.')[0].replace(/[^a-zA-Z0-9]/g, ' ').trim();
  if (!cleaned) return 'TCE Student';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Verifies a Google ID token via google-auth-library, enforces @student.tce.edu.in
 * and email_verified === true, upserts the student record in MongoDB, and issues a JWT.
 */
export async function authenticateStudentWithGoogle(
  { idToken },
  {
    googleClientId = env.googleClientId,
    jwtSecret = env.jwtSecret,
    allowedDomain = env.allowedStudentDomain || 'student.tce.edu.in',
    verifyTokenFn = null,
    userModel = User,
  } = {}
) {
  if (!googleClientId) {
    throw new ApiError(500, 'Google OAuth Client ID (GOOGLE_CLIENT_ID) is not configured on the server.');
  }
  if (!jwtSecret) {
    throw new ApiError(500, 'JWT_SECRET is not configured on the server.');
  }

  let payload;
  try {
    if (verifyTokenFn) {
      payload = await verifyTokenFn(idToken, googleClientId);
    } else {
      const client = getOAuthClient(googleClientId);
      const ticket = await client.verifyIdToken({
        idToken,
        audience: googleClientId,
      });
      payload = ticket.getPayload();
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(401, 'Invalid or expired Google ID token.');
  }

  if (!payload || !payload.email) {
    throw new ApiError(401, 'Google ID token payload did not include an email address.');
  }

  if (payload.email_verified !== true) {
    throw new ApiError(403, 'Google account email must be verified before signing in.');
  }

  const email = payload.email.trim().toLowerCase();
  const domainSuffix = `@${allowedDomain}`;
  const hostedDomain = payload.hd ? payload.hd.trim().toLowerCase() : null;

  if (!email.endsWith(domainSuffix) || (hostedDomain && hostedDomain !== allowedDomain)) {
    throw new ApiError(
      403,
      `Access denied: Only verified Google accounts ending with @${allowedDomain} are permitted.`
    );
  }

  if (userModel === User && mongoose.connection.readyState !== 1) {
    throw new ApiError(503, 'Database connection is not active. Please configure MongoDB and try again.');
  }

  const googleSub = payload.sub ? String(payload.sub).trim() : undefined;
  const resolvedName = (payload.name && payload.name.trim()) || deriveNameFromEmail(email);
  const avatarUrl = (payload.picture && payload.picture.trim()) || '';
  const avatarInitials = computeInitials(resolvedName, email);
  const now = new Date();

  const existingQuery = googleSub
    ? { $or: [{ email }, { googleSub }] }
    : { email };

  let userDoc = await userModel.findOne(existingQuery);

  if (userDoc) {
    if (userDoc.role !== 'STUDENT') {
      throw new ApiError(403, 'This institutional account is not permitted for student login.');
    }
    if (userDoc.active === false) {
      throw new ApiError(
        403,
        'Your student examination access has been deactivated. Contact the examination administrator.'
      );
    }

    userDoc.name = resolvedName;
    userDoc.email = email;
    if (googleSub) userDoc.googleSub = googleSub;
    if (avatarUrl) userDoc.avatarUrl = avatarUrl;
    userDoc.avatarInitials = userDoc.avatarInitials || avatarInitials;
    userDoc.authProvider = 'GOOGLE';
    userDoc.emailVerified = true;
    userDoc.lastLoginAt = now;
    await userDoc.save();
  } else {
    userDoc = await userModel.create({
      name: resolvedName,
      email,
      role: 'STUDENT',
      registerNumber: '',
      ...(googleSub ? { googleSub } : {}),
      avatarUrl,
      avatarInitials,
      authProvider: 'GOOGLE',
      emailVerified: true,
      active: true,
      lastLoginAt: now,
    });
  }

  const profile =
    typeof userDoc.toPublicProfile === 'function'
      ? userDoc.toPublicProfile()
      : {
          id: String(userDoc._id),
          name: userDoc.name,
          email: userDoc.email,
          role: userDoc.role,
          registerNumber: userDoc.registerNumber || '',
          avatarUrl: userDoc.avatarUrl || '',
          avatarInitials: userDoc.avatarInitials || '',
          active: Boolean(userDoc.active),
          emailVerified: Boolean(userDoc.emailVerified),
          lastLoginAt: userDoc.lastLoginAt ? new Date(userDoc.lastLoginAt).toISOString() : null,
        };

  const token = signAuthToken(
    {
      userId: profile.id,
      email: profile.email,
      role: profile.role,
    },
    jwtSecret
  );

  return {
    success: true,
    role: 'STUDENT',
    authMethod: 'GOOGLE_OAUTH',
    token,
    user: profile,
  };
}
