import mongoose from 'mongoose';
import { ExamAttempt } from '../models/ExamAttempt.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeStudent(doc) {
  if (!doc) return null;
  if (typeof doc.toPublicProfile === 'function') {
    return doc.toPublicProfile();
  }
  const cleanRegNo = (doc.registerNumber || '').trim();
  return {
    id: String(doc._id || doc.id),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    registerNumber: cleanRegNo,
    profileCompleted: Boolean(cleanRegNo),
    avatarUrl: doc.avatarUrl || '',
    avatarInitials: doc.avatarInitials || '',
    authProvider: doc.authProvider || 'GOOGLE',
    active: Boolean(doc.active),
    emailVerified: Boolean(doc.emailVerified),
    lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}

export async function listStudents(
  { search = '', status = 'all', page = 1, limit = 10 } = {},
  { userModel = User } = {}
) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const skip = (safePage - 1) * safeLimit;

  const filter = { role: 'STUDENT' };

  if (status === 'active') {
    filter.active = true;
  } else if (status === 'inactive') {
    filter.active = false;
  }

  const trimmedSearch = String(search || '').trim();
  if (trimmedSearch) {
    const regex = new RegExp(escapeRegex(trimmedSearch), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { registerNumber: regex }];
  }

  const findChain = userModel.find(filter);
  const itemsRaw =
    typeof findChain.sort === 'function'
      ? await findChain
          .select('-passwordHash -googleSub')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(safeLimit)
          .lean()
      : await findChain;

  const [filteredTotal, totalRegisteredStudents, activeStudentsCount] = await Promise.all([
    userModel.countDocuments(filter),
    userModel.countDocuments({ role: 'STUDENT' }),
    userModel.countDocuments({ role: 'STUDENT', active: true }),
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredTotal / safeLimit));

  return {
    students: itemsRaw.map(serializeStudent),
    counts: {
      totalRegisteredStudents,
      activeStudentsCount,
      inactiveStudentsCount: Math.max(0, totalRegisteredStudents - activeStudentsCount),
    },
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: filteredTotal,
      totalPages,
    },
  };
}

export async function getStudentProfileById(
  studentId,
  { userModel = User, attemptModel = ExamAttempt } = {}
) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw new ApiError(400, 'Invalid student identifier.');
  }

  const student = await userModel
    .findOne({ _id: studentId, role: 'STUDENT' })
    .select('-passwordHash -googleSub');

  if (!student) {
    throw new ApiError(404, 'Student record not found.');
  }

  const attempts = await attemptModel
    .find({ studentId: student._id })
    .populate('examId', 'title subject code examDate durationMinutes totalMarks status')
    .sort({ createdAt: -1 })
    .limit(25)
    .lean();

  return {
    student: serializeStudent(student),
    attempts: attempts.map((attempt) => ({
      id: String(attempt._id),
      examId: attempt.examId?._id ? String(attempt.examId._id) : String(attempt.examId),
      examTitle: attempt.examId?.title || 'Examination',
      examSubject: attempt.examId?.subject || '',
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      startedAt: attempt.startedAt ? new Date(attempt.startedAt).toISOString() : null,
      submittedAt: attempt.submittedAt ? new Date(attempt.submittedAt).toISOString() : null,
      terminatedAt: attempt.terminatedAt ? new Date(attempt.terminatedAt).toISOString() : null,
      answeredQuestionCount: attempt.answeredQuestionCount || 0,
      totalQuestionCount: attempt.totalQuestionCount || 0,
      tabSwitchCount: attempt.tabSwitchCount || 0,
    })),
  };
}

export async function setStudentActiveStatus(
  studentId,
  active,
  { userModel = User } = {}
) {
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw new ApiError(400, 'Invalid student identifier.');
  }

  const student = await userModel
    .findOne({ _id: studentId, role: 'STUDENT' })
    .select('-passwordHash -googleSub');

  if (!student) {
    throw new ApiError(404, 'Student record not found.');
  }

  student.active = Boolean(active);
  await student.save();

  return serializeStudent(student);
}

/**
 * Resolves live student Register Numbers directly from MongoDB User documents,
 * including relationships through ExamAttempt.studentId for result reports and PDFs.
 */
export async function getStudentRegisterDirectory({ userModel = User, attemptModel = ExamAttempt } = {}) {
  const [students, attempts] = await Promise.all([
    userModel
      .find({ role: 'STUDENT' })
      .select('name email registerNumber active')
      .lean(),
    attemptModel
      .find({})
      .populate('studentId', 'name email registerNumber')
      .select('studentId')
      .lean(),
  ]);

  const byStudentId = {};
  const byEmail = {};
  const byAttemptId = {};

  students.forEach((s) => {
    const sid = String(s._id || s.id);
    const entry = {
      studentId: sid,
      name: s.name || '',
      email: (s.email || '').toLowerCase(),
      registerNumber: (s.registerNumber || '').trim(),
    };
    byStudentId[sid] = entry;
    if (entry.email) byEmail[entry.email] = entry;
  });

  attempts.forEach((att) => {
    const stu = att.studentId && typeof att.studentId === 'object' ? att.studentId : null;
    if (!stu) return;
    const sid = String(stu._id || stu.id);
    const entry = {
      studentId: sid,
      name: stu.name || '',
      email: (stu.email || '').toLowerCase(),
      registerNumber: (stu.registerNumber || '').trim(),
    };
    byAttemptId[String(att._id)] = entry;
    if (!byStudentId[sid]) byStudentId[sid] = entry;
    if (entry.email && !byEmail[entry.email]) byEmail[entry.email] = entry;
  });

  return {
    students: Object.values(byStudentId),
    byStudentId,
    byEmail,
    byAttemptId,
  };
}
