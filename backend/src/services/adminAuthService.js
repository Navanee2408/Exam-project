import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { ensureDatabaseConnected } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { signAuthToken } from './jwtService.js';

const BCRYPT_SALT_ROUNDS = 12;

function buildInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * One-time single-admin initialization.
 * Refuses to create a second ADMIN account or promote an existing STUDENT account.
 */
export async function initializeSingleAdmin(
  {
    adminEmail = env.adminEmail,
    adminPassword = env.adminPassword,
    adminName = env.adminName || 'Controller of Examinations',
    throwIfExists = false,
  } = {},
  {
    userModel = User,
    hashPasswordFn = (pw) => bcrypt.hash(pw, BCRYPT_SALT_ROUNDS),
  } = {}
) {
  const normalizedEmail = String(adminEmail || '').trim().toLowerCase();
  const rawPassword = String(adminPassword || '');
  const trimmedName = String(adminName || '').trim() || 'Controller of Examinations';

  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new ApiError(400, 'A valid ADMIN_EMAIL is required for admin initialization.');
  }
  if (rawPassword.length < 8) {
    throw new ApiError(400, 'ADMIN_PASSWORD must be at least 8 characters long.');
  }

  const existingAdmin = await userModel.findOne({ role: 'ADMIN' });
  if (existingAdmin) {
    if (throwIfExists) {
      throw new ApiError(
        409,
        'Single administrator account already exists. Multiple admin accounts are prohibited.'
      );
    }
    return {
      created: false,
      admin:
        typeof existingAdmin.toPublicProfile === 'function'
          ? existingAdmin.toPublicProfile()
          : existingAdmin,
    };
  }

  const conflictingUser = await userModel.findOne({ email: normalizedEmail });
  if (conflictingUser) {
    throw new ApiError(
      409,
      'Cannot initialize admin with an email already assigned to a student account.'
    );
  }

  const passwordHash = await hashPasswordFn(rawPassword);

  const createdAdmin = await userModel.create({
    name: trimmedName,
    email: normalizedEmail,
    role: 'ADMIN',
    authProvider: 'LOCAL',
    emailVerified: true,
    active: true,
    avatarInitials: buildInitials(trimmedName),
    passwordHash,
  });

  return {
    created: true,
    admin:
      typeof createdAdmin.toPublicProfile === 'function'
        ? createdAdmin.toPublicProfile()
        : createdAdmin,
  };
}

export async function ensureSingleAdminOnStartup(deps) {
  if (!env.adminEmail || !env.adminPassword) {
    logger.info('ADMIN_EMAIL/ADMIN_PASSWORD not set; skipping automatic admin seed on startup.');
    return null;
  }

  const result = await initializeSingleAdmin(
    {
      adminEmail: env.adminEmail,
      adminPassword: env.adminPassword,
      adminName: env.adminName,
      throwIfExists: false,
    },
    deps
  );

  if (result.created) {
    logger.info({ email: result.admin.email }, 'Initialized single TCE Examination Admin account.');
  } else {
    logger.info({ email: result.admin.email }, 'Verified existing single TCE Examination Admin account.');
  }
  return result;
}

export async function loginAdmin(
  { email, password },
  {
    userModel = User,
    comparePasswordFn = bcrypt.compare,
    signTokenFn = signAuthToken,
    ensureDbFn = ensureDatabaseConnected,
  } = {}
) {
  const startedAtMs = Date.now();
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (!normalizedEmail || !rawPassword) {
    throw new ApiError(400, 'Administrator email and password are required.');
  }

  let dbConnectMs = 0;
  if (userModel === User && mongoose.connection.readyState !== 1 && env.mongodbUri) {
    const dbStart = Date.now();
    try {
      await ensureDbFn();
    } catch {
      logger.warn(
        { event: 'admin_login', outcome: 'db_unavailable', durationMs: Date.now() - startedAtMs },
        'Admin login failed: database unavailable'
      );
      throw new ApiError(503, 'Database service is temporarily unavailable. Please retry.');
    }
    dbConnectMs = Date.now() - dbStart;
  }

  const queryStart = Date.now();
  const adminQuery = userModel.findOne({ email: normalizedEmail, role: 'ADMIN' });
  const admin =
    adminQuery && typeof adminQuery.select === 'function'
      ? await adminQuery.select('+passwordHash')
      : await adminQuery;
  const dbQueryMs = Date.now() - queryStart;

  if (!admin || !admin.passwordHash) {
    logger.warn(
      {
        event: 'admin_login',
        outcome: 'invalid_credentials',
        dbConnectMs,
        dbQueryMs,
        durationMs: Date.now() - startedAtMs,
      },
      'Admin login rejected: account not found or password unset'
    );
    throw new ApiError(401, 'Invalid administrator email or password.');
  }

  if (!admin.active) {
    logger.warn(
      { event: 'admin_login', outcome: 'disabled', durationMs: Date.now() - startedAtMs },
      'Admin login rejected: account disabled'
    );
    throw new ApiError(403, 'Administrator account is disabled.');
  }

  const bcryptStart = Date.now();
  const passwordValid = await comparePasswordFn(rawPassword, admin.passwordHash);
  const bcryptMs = Date.now() - bcryptStart;

  if (!passwordValid) {
    logger.warn(
      {
        event: 'admin_login',
        outcome: 'invalid_password',
        dbConnectMs,
        dbQueryMs,
        bcryptMs,
        durationMs: Date.now() - startedAtMs,
      },
      'Admin login rejected: invalid password'
    );
    throw new ApiError(401, 'Invalid administrator email or password.');
  }

  admin.lastLoginAt = new Date();
  if (typeof admin.save === 'function') {
    await admin.save();
  }

  const publicProfile =
    typeof admin.toPublicProfile === 'function' ? admin.toPublicProfile() : admin;

  const token = signTokenFn({
    userId: String(admin._id || publicProfile.id),
    email: admin.email,
    role: 'ADMIN',
  });

  logger.info(
    {
      event: 'admin_login',
      outcome: 'success',
      dbConnectMs,
      dbQueryMs,
      bcryptMs,
      durationMs: Date.now() - startedAtMs,
    },
    'Admin login succeeded'
  );

  return {
    success: true,
    role: 'ADMIN',
    authMethod: 'ADMIN_PASSWORD',
    user: publicProfile,
    token,
  };
}

export async function getAdminProfile(adminId, { userModel = User } = {}) {
  const admin = await userModel.findOne({ _id: adminId, role: 'ADMIN' });
  if (!admin) {
    throw new ApiError(404, 'Administrator account not found.');
  }
  return typeof admin.toPublicProfile === 'function' ? admin.toPublicProfile() : admin;
}

export async function updateAdminProfile(
  adminId,
  { name, avatarUrl },
  { userModel = User } = {}
) {
  const admin = await userModel.findOne({ _id: adminId, role: 'ADMIN' });
  if (!admin) {
    throw new ApiError(404, 'Administrator account not found.');
  }

  if (typeof name === 'string') {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      throw new ApiError(400, 'Display name must be between 2 and 100 characters.');
    }
    admin.name = trimmed;
    admin.avatarInitials = buildInitials(trimmed);
  }

  if (typeof avatarUrl === 'string') {
    admin.avatarUrl = avatarUrl.trim();
  }

  if (typeof admin.save === 'function') {
    await admin.save();
  }

  return typeof admin.toPublicProfile === 'function' ? admin.toPublicProfile() : admin;
}

export async function changeAdminPassword(
  adminId,
  { currentPassword, newPassword },
  {
    userModel = User,
    comparePasswordFn = bcrypt.compare,
    hashPasswordFn = (pw) => bcrypt.hash(pw, BCRYPT_SALT_ROUNDS),
  } = {}
) {
  const query = userModel.findOne({ _id: adminId, role: 'ADMIN' });
  const admin =
    query && typeof query.select === 'function'
      ? await query.select('+passwordHash')
      : await query;

  if (!admin || !admin.passwordHash) {
    throw new ApiError(404, 'Administrator account not found.');
  }

  const currentValid = await comparePasswordFn(String(currentPassword || ''), admin.passwordHash);
  if (!currentValid) {
    throw new ApiError(401, 'Current password is incorrect.');
  }

  if (String(newPassword || '') === String(currentPassword || '')) {
    throw new ApiError(400, 'New password must be different from the current password.');
  }

  admin.passwordHash = await hashPasswordFn(String(newPassword));
  if (typeof admin.save === 'function') {
    await admin.save();
  }

  return {
    success: true,
    message: 'Administrator password updated successfully.',
  };
}
