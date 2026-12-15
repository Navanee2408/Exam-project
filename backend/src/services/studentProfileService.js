import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

export function validateAndNormalizeRegisterNumber(rawValue, patternOverride = env.registerNumberPattern) {
  if (typeof rawValue !== 'string') {
    throw new ApiError(400, 'Register Number is required.');
  }
  const trimmed = rawValue.trim();
  if (!trimmed) {
    throw new ApiError(400, 'Register Number cannot be empty.');
  }

  const regex = new RegExp(patternOverride || '^[A-Za-z0-9]{5,20}$');
  if (!regex.test(trimmed)) {
    throw new ApiError(
      400,
      'Register Number must be 5 to 20 alphanumeric characters with no spaces or symbols (e.g., 22CS001 or 0022101).'
    );
  }

  // Preserve leading zeros strictly as string characters; uppercase letters consistently
  return trimmed.toUpperCase();
}

export async function getStudentOwnProfile(studentId, { userModel = User } = {}) {
  const student = await userModel
    .findOne({ _id: studentId, role: 'STUDENT' })
    .select('-passwordHash -googleSub');

  if (!student) {
    throw new ApiError(404, 'Student profile not found.');
  }

  return typeof student.toPublicProfile === 'function' ? student.toPublicProfile() : student;
}

export async function updateStudentRegisterNumber(
  studentId,
  { registerNumber },
  { userModel = User, patternOverride = env.registerNumberPattern } = {}
) {
  const normalized = validateAndNormalizeRegisterNumber(registerNumber, patternOverride);

  const student = await userModel
    .findOne({ _id: studentId, role: 'STUDENT' })
    .select('-passwordHash -googleSub');

  if (!student) {
    throw new ApiError(404, 'Student account not found.');
  }

  if (!student.active) {
    throw new ApiError(403, 'Deactivated student accounts cannot modify profile details.');
  }

  const duplicate = await userModel.findOne({
    _id: { $ne: student._id },
    role: 'STUDENT',
    registerNumber: normalized,
  });

  if (duplicate) {
    throw new ApiError(
      409,
      'This Register Number is already registered to another student account.'
    );
  }

  student.registerNumber = normalized;

  try {
    if (typeof student.save === 'function') {
      await student.save();
    }
  } catch (err) {
    if (err?.code === 11000) {
      throw new ApiError(
        409,
        'This Register Number is already registered to another student account.'
      );
    }
    throw err;
  }

  return typeof student.toPublicProfile === 'function' ? student.toPublicProfile() : student;
}
