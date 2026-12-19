import mongoose from 'mongoose';
import { Exam } from '../models/Exam.js';
import { ExamAttempt } from '../models/ExamAttempt.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

const WRITING_STATUSES = ['Active', 'Warning', 'Final Warning', 'Disconnected'];

function serializeAttemptRow(attempt) {
  const student = attempt.studentId && typeof attempt.studentId === 'object' ? attempt.studentId : null;
  const exam = attempt.examId && typeof attempt.examId === 'object' ? attempt.examId : null;

  const effectiveStatus =
    attempt.status === 'Terminated' && attempt.reattemptStatus === 'Approved'
      ? 'Reattempt Approved'
      : attempt.status;

  return {
    id: String(attempt._id),
    studentId: student?._id ? String(student._id) : String(attempt.studentId),
    studentName: student?.name || 'Student',
    studentEmail: student?.email || '',
    registerNumber: student?.registerNumber || '',
    examId: exam?._id ? String(exam._id) : String(attempt.examId),
    examExternalId: exam?.externalId || (exam?._id ? String(exam._id) : String(attempt.examId)),
    examName: exam?.title || 'Examination',
    examSubject: exam?.subject || '',
    attemptNumber: attempt.attemptNumber || 1,
    startedAt: attempt.startedAt ? new Date(attempt.startedAt).toISOString() : null,
    submittedAt: attempt.submittedAt ? new Date(attempt.submittedAt).toISOString() : null,
    terminatedAt: attempt.terminatedAt ? new Date(attempt.terminatedAt).toISOString() : null,
    terminationReason: attempt.terminationReason || '',
    status: attempt.status,
    effectiveStatus,
    reattemptStatus: attempt.reattemptStatus || 'None',
    reattemptDurationMinutes: attempt.reattemptDurationMinutes || exam?.durationMinutes || 45,
    answeredQuestionCount: Number(attempt.answeredQuestionCount || 0),
    totalQuestionCount: Number(attempt.totalQuestionCount || exam?.totalQuestions || 0),
    tabSwitchCount: Number(attempt.tabSwitchCount || 0),
    focusLossCount: Number(attempt.focusLossCount || 0),
    fullscreenExitCount: Number(attempt.fullscreenExitCount || 0),
    lastActivityAt: attempt.lastActivityAt ? new Date(attempt.lastActivityAt).toISOString() : null,
  };
}

export async function findExistingExamByRef(examRef, { examModel = Exam } = {}) {
  const refStr = String(examRef || '').trim();
  if (!refStr) {
    throw new ApiError(400, 'Exam ID is required.');
  }

  let exam = null;
  if (mongoose.Types.ObjectId.isValid(refStr)) {
    exam = await examModel.findById(refStr);
  }
  if (!exam) {
    exam = await examModel.findOne({ externalId: refStr });
  }
  if (!exam) {
    throw new ApiError(404, 'Examination record not found.');
  }
  return exam;
}

export async function findOrCreateExamByRef(
  examRef,
  examSnapshot = {},
  { examModel = Exam, adminId = null } = {}
) {
  const refStr = String(examRef || '').trim();
  let exam = null;

  if (mongoose.Types.ObjectId.isValid(refStr)) {
    exam = await examModel.findById(refStr);
  }
  if (!exam && refStr) {
    exam = await examModel.findOne({ externalId: refStr });
  }

  if (exam) {
    const updatableStrings = ['code', 'title', 'subject', 'description', 'examDate', 'startTime', 'endTime', 'status'];
    updatableStrings.forEach((field) => {
      if (examSnapshot[field] !== undefined) {
        exam[field] = examSnapshot[field];
      }
    });
    const updatableNumbers = ['durationMinutes', 'totalMarks', 'passPercentage', 'maxTabSwitches', 'negativeMarkValue', 'totalQuestions'];
    updatableNumbers.forEach((field) => {
      if (typeof examSnapshot[field] === 'number' && !Number.isNaN(examSnapshot[field])) {
        exam[field] = examSnapshot[field];
      }
    });
    if (typeof examSnapshot.negativeMarkingEnabled === 'boolean') {
      exam.negativeMarkingEnabled = examSnapshot.negativeMarkingEnabled;
    }
    if (typeof examSnapshot.passFailEnabled === 'boolean') {
      exam.passFailEnabled = examSnapshot.passFailEnabled;
      if (!examSnapshot.passFailEnabled) {
        exam.passingMarks = null;
      }
    }
    if (
      exam.passFailEnabled &&
      typeof examSnapshot.passingMarks === 'number' &&
      !Number.isNaN(examSnapshot.passingMarks)
    ) {
      exam.passingMarks = examSnapshot.passingMarks;
    }
    if (typeof examSnapshot.resultsPublished === 'boolean') {
      exam.resultsPublished = examSnapshot.resultsPublished;
      exam.resultsPublishedAt = examSnapshot.resultsPublished
        ? exam.resultsPublishedAt || new Date()
        : null;
    }
    if (Array.isArray(examSnapshot.questionIds)) {
      exam.questionIds = examSnapshot.questionIds;
    }
    if (examSnapshot.startedAt !== undefined) {
      exam.startedAt = examSnapshot.startedAt ? new Date(examSnapshot.startedAt) : null;
    }
    if (examSnapshot.endedAt !== undefined) {
      exam.endedAt = examSnapshot.endedAt ? new Date(examSnapshot.endedAt) : null;
    }
    if (typeof exam.save === 'function') {
      await exam.save();
    }
    return exam;
  }

  if (!examSnapshot.title) {
    throw new ApiError(404, 'Examination record not found.');
  }

  const passFailEnabled = Boolean(examSnapshot.passFailEnabled);
  const passingMarks =
    passFailEnabled &&
    typeof examSnapshot.passingMarks === 'number' &&
    !Number.isNaN(examSnapshot.passingMarks)
      ? Number(examSnapshot.passingMarks)
      : null;
  const resultsPublished = Boolean(examSnapshot.resultsPublished);

  exam = await examModel.create({
    externalId: refStr || undefined,
    code: examSnapshot.code || '',
    title: String(examSnapshot.title).trim(),
    subject: String(examSnapshot.subject || 'General').trim(),
    description: examSnapshot.description || '',
    examDate: examSnapshot.examDate || '',
    startTime: examSnapshot.startTime || '',
    endTime: examSnapshot.endTime || '',
    durationMinutes: Number(examSnapshot.durationMinutes || 45),
    totalMarks: Number(examSnapshot.totalMarks || 0),
    passPercentage: Number(examSnapshot.passPercentage || 50),
    passFailEnabled,
    passingMarks,
    resultsPublished,
    resultsPublishedAt: resultsPublished ? new Date() : null,
    maxTabSwitches: Number(examSnapshot.maxTabSwitches || 5),
    negativeMarkingEnabled: Boolean(examSnapshot.negativeMarkingEnabled),
    negativeMarkValue: Number(examSnapshot.negativeMarkValue || 0),
    questionIds: Array.isArray(examSnapshot.questionIds) ? examSnapshot.questionIds : [],
    totalQuestions: Number(examSnapshot.totalQuestions || 0),
    status: examSnapshot.status || 'Live',
    startedAt: examSnapshot.startedAt ? new Date(examSnapshot.startedAt) : null,
    endedAt: examSnapshot.endedAt ? new Date(examSnapshot.endedAt) : null,
    createdBy: adminId || null,
  });

  return exam;
}

function serializeExamSummary(ex) {
  if (typeof ex.toSummary === 'function') {
    return ex.toSummary();
  }
  const mongoId = String(ex._id || ex.id);
  const externalId = ex.externalId || mongoId;
  const passFailEnabled = Boolean(ex.passFailEnabled);
  return {
    id: externalId,
    mongoId,
    externalId,
    code: ex.code || '',
    title: ex.title,
    subject: ex.subject,
    description: ex.description || '',
    examDate: ex.examDate || '',
    startTime: ex.startTime || '',
    endTime: ex.endTime || '',
    durationMinutes: Number(ex.durationMinutes || 0),
    totalMarks: Number(ex.totalMarks || 0),
    passPercentage: Number(ex.passPercentage || 50),
    passFailEnabled,
    passingMarks:
      passFailEnabled && ex.passingMarks !== null && ex.passingMarks !== undefined
        ? Number(ex.passingMarks)
        : null,
    resultsPublished: Boolean(ex.resultsPublished),
    resultsPublishedAt: ex.resultsPublishedAt ? new Date(ex.resultsPublishedAt).toISOString() : null,
    maxTabSwitches: Number(ex.maxTabSwitches || 5),
    negativeMarkingEnabled: Boolean(ex.negativeMarkingEnabled),
    negativeMarkValue: Number(ex.negativeMarkValue || 0),
    questionIds: Array.isArray(ex.questionIds) ? ex.questionIds : [],
    totalQuestions: Number(ex.totalQuestions || 0),
    status: ex.status,
    startedAt: ex.startedAt ? new Date(ex.startedAt).toISOString() : null,
    endedAt: ex.endedAt ? new Date(ex.endedAt).toISOString() : null,
    createdAt: ex.createdAt ? new Date(ex.createdAt).toISOString() : null,
  };
}

export async function setExamResultsPublication(
  examRef,
  resultsPublished,
  { examModel = Exam } = {}
) {
  const refStr = String(examRef || '').trim();
  const filter = mongoose.Types.ObjectId.isValid(refStr)
    ? { $or: [{ _id: refStr }, { externalId: refStr }] }
    : { externalId: refStr };

  const exam = await examModel.findOne(filter);
  if (!exam) {
    throw new ApiError(404, 'Examination record not found.');
  }

  exam.resultsPublished = Boolean(resultsPublished);
  exam.resultsPublishedAt = exam.resultsPublished ? exam.resultsPublishedAt || new Date() : null;
  if (typeof exam.save === 'function') {
    await exam.save();
  }
  return serializeExamSummary(exam);
}

export async function listAdminExams({ examModel = Exam } = {}) {
  const docs = await examModel.find({}).sort({ createdAt: -1 }).lean();
  return docs.map(serializeExamSummary);
}

export async function listPublishedStudentExams({ examModel = Exam } = {}) {
  const docs = await examModel
    .find({ status: { $nin: ['Draft', 'Cancelled'] } })
    .sort({ createdAt: -1 })
    .lean();
  return docs.map(serializeExamSummary);
}

export async function deleteAdminExam(examRef, { examModel = Exam } = {}) {
  const refStr = String(examRef || '').trim();
  const filter = mongoose.Types.ObjectId.isValid(refStr)
    ? { $or: [{ _id: refStr }, { externalId: refStr }] }
    : { externalId: refStr };

  const deleted = await examModel.findOneAndDelete(filter);
  if (!deleted) {
    throw new ApiError(404, 'Examination record not found.');
  }
  return serializeExamSummary(deleted);
}

export async function getExamParticipationOverview(
  { examId = 'ALL', status = 'ALL', search = '', page = 1, limit = 25 } = {},
  { examModel = Exam, attemptModel = ExamAttempt, userModel = User } = {}
) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));

  const [totalRegisteredStudents, examsRaw, allAttemptsRaw] = await Promise.all([
    userModel.countDocuments({ role: 'STUDENT' }),
    examModel.find({}).sort({ createdAt: -1 }).lean(),
    attemptModel
      .find({})
      .populate('studentId', 'name email registerNumber active')
      .populate('examId', 'title subject code externalId totalQuestions durationMinutes maxTabSwitches status')
      .sort({ lastActivityAt: -1, createdAt: -1 })
      .lean(),
  ]);

  const examSummaries = examsRaw.map((exam) => {
    const eid = String(exam._id);
    const examAttempts = allAttemptsRaw.filter(
      (a) => String(a.examId?._id || a.examId) === eid
    );
    const startedStudentIds = new Set(
      examAttempts.map((a) => String(a.studentId?._id || a.studentId))
    );
    const startedCount = startedStudentIds.size;
    const notStartedCount = Math.max(0, totalRegisteredStudents - startedCount);
    const currentlyWritingCount = examAttempts.filter((a) =>
      WRITING_STATUSES.includes(a.status)
    ).length;
    const submittedCount = examAttempts.filter((a) => a.status === 'Submitted').length;
    const terminatedCount = examAttempts.filter((a) => a.status === 'Terminated').length;

    return {
      examId: eid,
      externalId: exam.externalId || eid,
      code: exam.code || '',
      title: exam.title,
      subject: exam.subject,
      status: exam.status,
      totalRegisteredStudents,
      startedCount,
      notStartedCount,
      currentlyWritingCount,
      submittedCount,
      terminatedCount,
    };
  });

  let selectedExamObjectId = null;
  if (examId && examId !== 'ALL') {
    const matchedExam = examsRaw.find(
      (e) => String(e._id) === examId || e.externalId === examId
    );
    selectedExamObjectId = matchedExam ? String(matchedExam._id) : examId;
  }

  const scopedAttempts = allAttemptsRaw.filter((a) => {
    if (!selectedExamObjectId) return true;
    return String(a.examId?._id || a.examId) === selectedExamObjectId;
  });

  const serializedScoped = scopedAttempts.map(serializeAttemptRow);

  const searchLower = String(search || '').trim().toLowerCase();
  const filteredAttempts = serializedScoped.filter((row) => {
    const statusOk =
      status === 'ALL' ||
      row.status === status ||
      row.effectiveStatus === status;
    const searchOk =
      !searchLower ||
      row.studentName.toLowerCase().includes(searchLower) ||
      row.studentEmail.toLowerCase().includes(searchLower) ||
      row.registerNumber.toLowerCase().includes(searchLower);
    return statusOk && searchOk;
  });

  const totalFiltered = filteredAttempts.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / safeLimit));
  const paginatedAttempts = filteredAttempts.slice(
    (safePage - 1) * safeLimit,
    safePage * safeLimit
  );

  const startedStudentsScoped = new Set(serializedScoped.map((r) => r.studentId)).size;
  const summary = {
    totalRegisteredStudents,
    startedCount: startedStudentsScoped,
    notStartedCount: Math.max(0, totalRegisteredStudents - startedStudentsScoped),
    currentlyWritingCount: serializedScoped.filter((r) =>
      WRITING_STATUSES.includes(r.status)
    ).length,
    warningCount: serializedScoped.filter((r) =>
      ['Warning', 'Final Warning'].includes(r.status)
    ).length,
    submittedCount: serializedScoped.filter((r) => r.status === 'Submitted').length,
    terminatedCount: serializedScoped.filter((r) => r.status === 'Terminated').length,
  };

  return {
    summary,
    examSummaries,
    attempts: paginatedAttempts,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: totalFiltered,
      totalPages,
    },
    lastUpdatedAt: new Date().toISOString(),
  };
}

export async function getAttemptDetailsById(
  attemptId,
  { attemptModel = ExamAttempt } = {}
) {
  if (!mongoose.Types.ObjectId.isValid(attemptId)) {
    throw new ApiError(400, 'Invalid attempt identifier.');
  }

  const attempt = await attemptModel
    .findById(attemptId)
    .populate('studentId', 'name email registerNumber active lastLoginAt createdAt')
    .populate('examId', 'title subject code examDate durationMinutes totalMarks maxTabSwitches totalQuestions status')
    .lean();

  if (!attempt) {
    throw new ApiError(404, 'Examination attempt not found.');
  }

  const history = await attemptModel
    .find({
      studentId: attempt.studentId?._id || attempt.studentId,
      examId: attempt.examId?._id || attempt.examId,
    })
    .sort({ attemptNumber: -1 })
    .lean();

  return {
    attempt: {
      ...serializeAttemptRow(attempt),
      events: (attempt.events || []).map((ev) => ({
        type: ev.type,
        label: ev.label,
        timestamp: ev.timestamp ? new Date(ev.timestamp).toISOString() : null,
      })),
    },
    history: history.map((h) => ({
      id: String(h._id),
      attemptNumber: h.attemptNumber,
      status: h.status,
      reattemptStatus: h.reattemptStatus,
      tabSwitchCount: h.tabSwitchCount,
      startedAt: h.startedAt ? new Date(h.startedAt).toISOString() : null,
      submittedAt: h.submittedAt ? new Date(h.submittedAt).toISOString() : null,
      terminatedAt: h.terminatedAt ? new Date(h.terminatedAt).toISOString() : null,
    })),
  };
}

function deriveStatusFromSwitches(tabSwitches, maxSwitches, currentStatus) {
  if (currentStatus === 'Submitted' || currentStatus === 'Terminated') {
    return currentStatus;
  }
  if (tabSwitches >= maxSwitches) return 'Final Warning';
  if (tabSwitches >= 1) return 'Warning';
  return 'Active';
}

export async function startStudentAttempt(
  { studentId, examId, examSnapshot = {} },
  { examModel = Exam, attemptModel = ExamAttempt, io = null } = {}
) {
  // Security: STUDENT requests must only look up an existing Exam document;
  // never create or mutate Exam fields using client-supplied examSnapshot.
  const exam = await findExistingExamByRef(examId, { examModel });
  const totalQ = Number(exam.totalQuestions || examSnapshot?.totalQuestions || 0);

  const existing = await attemptModel
    .find({ studentId, examId: exam._id })
    .sort({ attemptNumber: -1 });

  const latest = existing[0] || null;
  if (latest && ['Active', 'Warning', 'Final Warning', 'Disconnected'].includes(latest.status)) {
    if (latest.status === 'Disconnected') {
      latest.status = deriveStatusFromSwitches(
        latest.tabSwitchCount,
        exam.maxTabSwitches || 5,
        'Active'
      );
      latest.lastActivityAt = new Date();
      latest.events.push({
        type: 'RECONNECTED',
        label: 'Student reconnected to examination session',
        timestamp: new Date(),
      });
      await latest.save();
    }
    const populated = await attemptModel
      .findById(latest._id)
      .populate('studentId', 'name email registerNumber')
      .populate('examId', 'title subject code externalId totalQuestions durationMinutes')
      .lean();
    const row = serializeAttemptRow(populated);
    io?.to('admin:monitoring').emit('monitoring:attempt_updated', row);
    return row;
  }

  if (latest && latest.status === 'Submitted') {
    throw new ApiError(409, 'Examination has already been submitted.');
  }

  if (latest && latest.status === 'Terminated' && latest.reattemptStatus !== 'Approved') {
    throw new ApiError(
      403,
      'Your previous attempt was terminated. Contact the administrator for retry approval.'
    );
  }

  const nextNumber = latest ? latest.attemptNumber + 1 : 1;
  const now = new Date();

  if (latest && latest.status === 'Terminated' && latest.reattemptStatus === 'Approved') {
    latest.reattemptStatus = 'Used';
    await latest.save();
  }

  const created = await attemptModel.create({
    studentId,
    examId: exam._id,
    attemptNumber: nextNumber,
    status: 'Active',
    startedAt: now,
    answeredQuestionCount: 0,
    totalQuestionCount: totalQ,
    tabSwitchCount: 0,
    focusLossCount: 0,
    fullscreenExitCount: 0,
    lastActivityAt: now,
    events: [
      {
        type: 'EXAM_STARTED',
        label:
          nextNumber > 1
            ? `Reattempt #${nextNumber} started (Fullscreen verified)`
            : 'Examination started (Fullscreen verified)',
        timestamp: now,
      },
    ],
  });

  const populated = await attemptModel
    .findById(created._id)
    .populate('studentId', 'name email registerNumber')
    .populate('examId', 'title subject code externalId totalQuestions durationMinutes')
    .lean();

  const row = serializeAttemptRow(populated);
  io?.to('admin:monitoring').emit('monitoring:attempt_updated', row);
  io?.to('admin:monitoring').emit('monitoring:alert', {
    type: 'EXAM_STARTED',
    title: 'Student Started Examination',
    message: `${row.studentName} started ${row.examName} (Attempt #${row.attemptNumber}).`,
    timestamp: now.toISOString(),
  });
  return row;
}

export async function recordStudentAttemptEvent(
  {
    studentId,
    attemptId,
    answeredQuestionCount,
    totalQuestionCount,
    eventType,
    label,
    countsAsTabSwitch = false,
    countsAsFocusLoss = false,
    countsAsFullscreenExit = false,
  },
  { attemptModel = ExamAttempt, examModel = Exam, io = null } = {}
) {
  if (!mongoose.Types.ObjectId.isValid(attemptId)) {
    throw new ApiError(400, 'Invalid attempt identifier.');
  }

  const attempt = await attemptModel.findOne({ _id: attemptId, studentId });
  if (!attempt) {
    throw new ApiError(404, 'Active attempt not found.');
  }

  if (['Submitted', 'Terminated'].includes(attempt.status)) {
    const populatedDone = await attemptModel
      .findById(attempt._id)
      .populate('studentId', 'name email registerNumber')
      .populate('examId', 'title subject code externalId totalQuestions durationMinutes')
      .lean();
    return serializeAttemptRow(populatedDone);
  }

  const exam = await examModel.findById(attempt.examId).lean();
  const maxTabSwitches = Number(exam?.maxTabSwitches || 5);
  const now = new Date();

  if (typeof answeredQuestionCount === 'number' && answeredQuestionCount >= 0) {
    attempt.answeredQuestionCount = answeredQuestionCount;
  }
  if (typeof totalQuestionCount === 'number' && totalQuestionCount >= 0) {
    attempt.totalQuestionCount = totalQuestionCount;
  }

  if (countsAsTabSwitch) {
    attempt.tabSwitchCount += 1;
  }
  if (countsAsFocusLoss) {
    attempt.focusLossCount += 1;
  }
  if (countsAsFullscreenExit) {
    attempt.fullscreenExitCount += 1;
  }

  if (eventType) {
    attempt.events.push({
      type: String(eventType).slice(0, 60),
      label: String(label || eventType).slice(0, 200),
      timestamp: now,
    });
  }

  attempt.lastActivityAt = now;

  if (attempt.tabSwitchCount > maxTabSwitches) {
    attempt.status = 'Terminated';
    attempt.terminatedAt = now;
    attempt.terminationReason = `Exceeded maximum allowed tab switches (${maxTabSwitches})`;
    attempt.reattemptStatus = 'Pending';
    attempt.events.push({
      type: 'ATTEMPT_TERMINATED',
      label: attempt.terminationReason,
      timestamp: now,
    });
  } else {
    attempt.status = deriveStatusFromSwitches(
      attempt.tabSwitchCount,
      maxTabSwitches,
      attempt.status
    );
  }

  await attempt.save();

  const populated = await attemptModel
    .findById(attempt._id)
    .populate('studentId', 'name email registerNumber')
    .populate('examId', 'title subject code externalId totalQuestions durationMinutes')
    .lean();

  const row = serializeAttemptRow(populated);
  io?.to('admin:monitoring').emit('monitoring:attempt_updated', row);

  if (row.status === 'Terminated') {
    io?.to('admin:monitoring').emit('monitoring:alert', {
      type: 'ATTEMPT_TERMINATED',
      title: 'Attempt Auto-Terminated',
      message: `${row.studentName} exceeded ${maxTabSwitches} tab switches in ${row.examName}.`,
      timestamp: now.toISOString(),
    });
  }

  return row;
}

function computePassFailStatus({ exam, obtainedMarks, attemptStatus }) {
  const passFailEnabled = Boolean(exam?.passFailEnabled);
  if (!passFailEnabled) {
    return {
      passFailEnabled: false,
      passingMarks: null,
      passed: null,
    };
  }

  const passingMarks =
    exam?.passingMarks !== null && exam?.passingMarks !== undefined
      ? Number(exam.passingMarks)
      : 0;

  if (attemptStatus === 'TERMINATED') {
    return { passFailEnabled: true, passingMarks, passed: false };
  }
  if (obtainedMarks === null || obtainedMarks === undefined) {
    return { passFailEnabled: true, passingMarks, passed: null };
  }

  return {
    passFailEnabled: true,
    passingMarks,
    passed: Number(obtainedMarks) >= passingMarks,
  };
}

export async function submitStudentAttempt(
  {
    studentId,
    attemptId,
    answeredQuestionCount,
    totalQuestionCount,
    resultRefId,
    correctAnswers,
    wrongAnswers,
    unansweredQuestions,
    obtainedMarks,
    maxMarks,
    percentage,
    passed,
    attemptStatus,
    isTermination = false,
    terminationReason = null,
    tabSwitchCount,
    fullscreenExitCount,
  },
  { attemptModel = ExamAttempt, examModel = Exam, io = null } = {}
) {
  if (!mongoose.Types.ObjectId.isValid(attemptId)) {
    throw new ApiError(400, 'Invalid attempt identifier.');
  }

  const attempt = await attemptModel.findOne({ _id: attemptId, studentId });
  if (!attempt) {
    throw new ApiError(404, 'Attempt not found.');
  }

  const examDoc = examModel?.findById ? await examModel.findById(attempt.examId) : null;

  const resolveAuthoritativePassed = (resolvedMarks, resolvedAttemptStatus) => {
    if (!examDoc) {
      return typeof passed === 'boolean' ? passed : null;
    }
    return computePassFailStatus({
      exam: examDoc,
      obtainedMarks: resolvedMarks,
      attemptStatus: resolvedAttemptStatus,
    }).passed;
  };

  const applyEvaluationIfMissing = (resolvedAttemptStatus) => {
    if (attempt.obtainedMarks === null || attempt.obtainedMarks === undefined) {
      if (typeof resultRefId === 'string' && resultRefId.trim()) {
        attempt.resultRefId = resultRefId.trim();
      }
      if (typeof correctAnswers === 'number') attempt.correctAnswers = correctAnswers;
      if (typeof wrongAnswers === 'number') attempt.wrongAnswers = wrongAnswers;
      if (typeof unansweredQuestions === 'number') {
        attempt.unansweredQuestions = unansweredQuestions;
      }
      if (typeof obtainedMarks === 'number') attempt.obtainedMarks = obtainedMarks;
      if (typeof maxMarks === 'number') attempt.maxMarks = maxMarks;
      if (typeof percentage === 'number') attempt.percentage = percentage;
      attempt.passed = resolveAuthoritativePassed(
        typeof obtainedMarks === 'number' ? obtainedMarks : attempt.obtainedMarks,
        resolvedAttemptStatus
      );
      if (attemptStatus) attempt.attemptResultStatus = attemptStatus;
    }
  };

  const buildSafeSubmissionAck = (populatedRow, examMeta) => {
    const published = Boolean(examMeta?.resultsPublished);
    return {
      ...serializeAttemptRow(populatedRow),
      resultsPublished: published,
      submissionMessage: published
        ? 'Your examination has been submitted and evaluated.'
        : 'Your examination has been submitted successfully. Results will be announced by the examination administrator.',
    };
  };

  if (attempt.status === 'Submitted' || (attempt.status === 'Terminated' && !isTermination)) {
    const existingStatus = attempt.status === 'Terminated' ? 'TERMINATED' : attemptStatus || 'SUBMITTED';
    if (attempt.obtainedMarks === null && typeof obtainedMarks === 'number') {
      applyEvaluationIfMissing(existingStatus);
      await attempt.save();
    }
    const populatedExisting = await attemptModel
      .findById(attempt._id)
      .populate('studentId', 'name email registerNumber')
      .populate(
        'examId',
        'title subject code externalId totalQuestions durationMinutes resultsPublished passFailEnabled passingMarks'
      )
      .lean();
    return buildSafeSubmissionAck(populatedExisting, populatedExisting?.examId || examDoc);
  }

  if (attempt.status === 'Terminated' && isTermination) {
    if (attempt.obtainedMarks === null && typeof obtainedMarks === 'number') {
      applyEvaluationIfMissing('TERMINATED');
      await attempt.save();
    }
    const populatedTerm = await attemptModel
      .findById(attempt._id)
      .populate('studentId', 'name email registerNumber')
      .populate(
        'examId',
        'title subject code externalId totalQuestions durationMinutes resultsPublished passFailEnabled passingMarks'
      )
      .lean();
    return buildSafeSubmissionAck(populatedTerm, populatedTerm?.examId || examDoc);
  }

  const now = new Date();
  if (typeof answeredQuestionCount === 'number' && answeredQuestionCount >= 0) {
    attempt.answeredQuestionCount = answeredQuestionCount;
  }
  if (typeof totalQuestionCount === 'number' && totalQuestionCount >= 0) {
    attempt.totalQuestionCount = totalQuestionCount;
  }
  if (typeof tabSwitchCount === 'number' && tabSwitchCount > attempt.tabSwitchCount) {
    attempt.tabSwitchCount = tabSwitchCount;
  }
  if (typeof fullscreenExitCount === 'number' && fullscreenExitCount > attempt.fullscreenExitCount) {
    attempt.fullscreenExitCount = fullscreenExitCount;
  }

  const targetResultStatus =
    isTermination || attemptStatus === 'TERMINATED' ? 'TERMINATED' : attemptStatus || 'SUBMITTED';
  applyEvaluationIfMissing(targetResultStatus);

  if (isTermination || attemptStatus === 'TERMINATED') {
    attempt.status = 'Terminated';
    attempt.attemptResultStatus = 'TERMINATED';
    attempt.terminatedAt = attempt.terminatedAt || now;
    attempt.terminationReason =
      terminationReason || attempt.terminationReason || 'Exceeded maximum allowed tab switches';
    attempt.reattemptStatus = attempt.reattemptStatus === 'None' ? 'Pending' : attempt.reattemptStatus;
    attempt.lastActivityAt = now;
    attempt.events.push({
      type: 'TAB_SWITCH_TERMINATION',
      label: `Attempt terminated: ${attempt.terminationReason}`,
      timestamp: now,
    });
  } else {
    attempt.status = 'Submitted';
    attempt.attemptResultStatus = attemptStatus || 'SUBMITTED';
    attempt.submittedAt = now;
    attempt.lastActivityAt = now;
    attempt.events.push({
      type: 'EXAM_SUBMITTED',
      label: `Examination submitted (${attempt.answeredQuestionCount}/${attempt.totalQuestionCount} answered)`,
      timestamp: now,
    });
  }

  await attempt.save();

  const populated = await attemptModel
    .findById(attempt._id)
    .populate('studentId', 'name email registerNumber')
    .populate(
      'examId',
      'title subject code externalId totalQuestions durationMinutes resultsPublished passFailEnabled passingMarks'
    )
    .lean();

  const row = serializeAttemptRow(populated);
  io?.to('admin:monitoring').emit('monitoring:attempt_updated', row);
  io?.to('admin:monitoring').emit('monitoring:alert', {
    type: isTermination ? 'ATTEMPT_TERMINATED' : 'EXAM_SUBMITTED',
    title: isTermination ? 'Attempt Auto-Terminated' : 'Examination Submitted',
    message: isTermination
      ? `${row.studentName} was terminated in ${row.examName}.`
      : `${row.studentName} submitted ${row.examName}.`,
    timestamp: now.toISOString(),
  });
  return buildSafeSubmissionAck(populated, populated?.examId || examDoc);
}

export async function backfillStudentAttemptResult(
  {
    studentId,
    backendAttemptId,
    examId,
    resultRefId,
    correctAnswers,
    wrongAnswers,
    unansweredQuestions,
    obtainedMarks,
    maxMarks,
    percentage,
    passed,
    attemptStatus = 'SUBMITTED',
  },
  { examModel = Exam, attemptModel = ExamAttempt } = {}
) {
  let attempt = null;
  let matchedExam = null;
  if (backendAttemptId && mongoose.Types.ObjectId.isValid(backendAttemptId)) {
    attempt = await attemptModel.findOne({ _id: backendAttemptId, studentId });
    if (attempt && examModel?.findById) {
      matchedExam = await examModel.findById(attempt.examId).lean();
    }
  }
  if (!attempt && examId) {
    const examFilter = mongoose.Types.ObjectId.isValid(examId)
      ? { $or: [{ _id: examId }, { externalId: examId }] }
      : { externalId: examId };
    matchedExam = await examModel.findOne(examFilter).lean();
    if (matchedExam) {
      attempt = await attemptModel
        .findOne({
          studentId,
          examId: matchedExam._id,
          status: { $in: ['Submitted', 'Terminated'] },
        })
        .sort({ attemptNumber: -1, createdAt: -1 });
    }
  }

  if (!attempt) {
    return { updated: false };
  }

  const resultsPublished = Boolean(matchedExam?.resultsPublished);

  // Never overwrite existing marks once recorded
  if (attempt.obtainedMarks !== null && attempt.obtainedMarks !== undefined) {
    return { updated: false, attemptId: String(attempt._id), resultsPublished };
  }

  const finalStatus =
    attemptStatus || (attempt.status === 'Terminated' ? 'TERMINATED' : 'SUBMITTED');
  const authoritativePassFail = matchedExam
    ? computePassFailStatus({
        exam: matchedExam,
        obtainedMarks,
        attemptStatus: finalStatus,
      }).passed
    : typeof passed === 'boolean'
    ? passed
    : null;

  attempt.resultRefId = resultRefId || attempt.resultRefId || '';
  attempt.correctAnswers = correctAnswers;
  attempt.wrongAnswers = wrongAnswers;
  attempt.unansweredQuestions = unansweredQuestions;
  attempt.obtainedMarks = obtainedMarks;
  attempt.maxMarks = maxMarks;
  attempt.percentage = percentage;
  attempt.passed = authoritativePassFail;
  attempt.attemptResultStatus = finalStatus;
  await attempt.save();

  return { updated: true, attemptId: String(attempt._id), resultsPublished };
}

function serializeResultRow(attempt) {
  const student =
    attempt.studentId && typeof attempt.studentId === 'object' ? attempt.studentId : null;
  const exam = attempt.examId && typeof attempt.examId === 'object' ? attempt.examId : null;

  const examMongoId = exam?._id ? String(exam._id) : String(attempt.examId);
  const examExternalId = exam?.externalId || examMongoId;
  const resolvedAttemptStatus =
    attempt.attemptResultStatus ||
    (attempt.status === 'Terminated' ? 'TERMINATED' : 'SUBMITTED');

  const rawRegNo = typeof student?.registerNumber === 'string' ? student.registerNumber.trim() : '';
  const totalQuestions = Number(
    attempt.totalQuestionCount ?? exam?.totalQuestions ?? 0
  );
  const answered = Number(attempt.answeredQuestionCount ?? 0);
  const hasEvaluatedScore =
    attempt.obtainedMarks !== null && attempt.obtainedMarks !== undefined;
  const obtainedMarksVal = hasEvaluatedScore ? Number(attempt.obtainedMarks ?? 0) : null;
  const passFail = computePassFailStatus({
    exam,
    obtainedMarks: obtainedMarksVal,
    attemptStatus: resolvedAttemptStatus,
  });

  return {
    id: attempt.resultRefId || String(attempt._id),
    backendAttemptId: String(attempt._id),
    attemptId: String(attempt._id),
    attemptNumber: attempt.attemptNumber || 1,
    studentId: student?._id ? String(student._id) : String(attempt.studentId),
    studentName: student?.name || 'Student',
    registerNumber: rawRegNo || 'Not Provided',
    email: student?.email || '',
    examId: examExternalId,
    examMongoId,
    examExternalId,
    examCode: exam?.code || '',
    examTitle: exam?.title || 'Examination',
    subject: exam?.subject || '',
    examDate: exam?.examDate || '',
    resultsPublished: Boolean(exam?.resultsPublished),
    passFailEnabled: passFail.passFailEnabled,
    passingMarks: passFail.passingMarks,
    totalQuestions,
    answeredQuestionCount: answered,
    correctAnswers: hasEvaluatedScore ? Number(attempt.correctAnswers ?? 0) : null,
    wrongAnswers: hasEvaluatedScore ? Number(attempt.wrongAnswers ?? 0) : null,
    unansweredQuestions: hasEvaluatedScore
      ? Number(attempt.unansweredQuestions ?? 0)
      : Math.max(0, totalQuestions - answered),
    obtainedMarks: obtainedMarksVal,
    maxMarks: Number(attempt.maxMarks ?? exam?.totalMarks ?? 0),
    percentage: hasEvaluatedScore ? Number(attempt.percentage ?? 0) : null,
    passed: passFail.passed,
    hasEvaluatedScore,
    attemptStatus: resolvedAttemptStatus,
    terminationReason: attempt.terminationReason || null,
    tabSwitchCount: Number(attempt.tabSwitchCount ?? 0),
    fullscreenExitCount: Number(attempt.fullscreenExitCount ?? 0),
    submittedAt: (
      attempt.submittedAt ||
      attempt.terminatedAt ||
      attempt.lastActivityAt ||
      attempt.createdAt
    )
      ? new Date(
          attempt.submittedAt ||
            attempt.terminatedAt ||
            attempt.lastActivityAt ||
            attempt.createdAt
        ).toISOString()
      : null,
  };
}

function serializeStudentResultRow(attempt) {
  const exam = attempt.examId && typeof attempt.examId === 'object' ? attempt.examId : null;
  if (Boolean(exam?.resultsPublished)) {
    return serializeResultRow(attempt);
  }

  // Strictly withhold all marks, percentages, pass/fail status, and answer breakdowns until admin publishes
  const student =
    attempt.studentId && typeof attempt.studentId === 'object' ? attempt.studentId : null;
  const examMongoId = exam?._id ? String(exam._id) : String(attempt.examId);
  const examExternalId = exam?.externalId || examMongoId;
  const resolvedAttemptStatus =
    attempt.attemptResultStatus ||
    (attempt.status === 'Terminated' ? 'TERMINATED' : 'SUBMITTED');
  const rawRegNo = typeof student?.registerNumber === 'string' ? student.registerNumber.trim() : '';

  return {
    id: attempt.resultRefId || String(attempt._id),
    backendAttemptId: String(attempt._id),
    attemptId: String(attempt._id),
    attemptNumber: attempt.attemptNumber || 1,
    studentId: student?._id ? String(student._id) : String(attempt.studentId),
    studentName: student?.name || 'Student',
    registerNumber: rawRegNo || 'Not Provided',
    email: student?.email || '',
    examId: examExternalId,
    examMongoId,
    examExternalId,
    examCode: exam?.code || '',
    examTitle: exam?.title || 'Examination',
    subject: exam?.subject || '',
    examDate: exam?.examDate || '',
    resultsPublished: false,
    passFailEnabled: Boolean(exam?.passFailEnabled),
    attemptStatus: resolvedAttemptStatus,
    submittedAt: (
      attempt.submittedAt ||
      attempt.terminatedAt ||
      attempt.lastActivityAt ||
      attempt.createdAt
    )
      ? new Date(
          attempt.submittedAt ||
            attempt.terminatedAt ||
            attempt.lastActivityAt ||
            attempt.createdAt
        ).toISOString()
      : null,
    statusMessage:
      'Your examination has been submitted successfully. Results will be announced by the examination administrator.',
  };
}

export async function getAdminExamResults(
  {
    examId = 'ALL',
    search = '',
    result = 'ALL',
    attemptStatus = 'ALL',
    sortMarks = 'none',
    page = 1,
    limit = 50,
  } = {},
  { examModel = Exam, attemptModel = ExamAttempt } = {}
) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

  const [examsRaw, attemptsRaw] = await Promise.all([
    examModel.find({}).sort({ createdAt: -1 }).lean(),
    attemptModel
      .find({ status: { $in: ['Submitted', 'Terminated'] } })
      .populate('studentId', 'name email registerNumber')
      .populate(
        'examId',
        'title subject code externalId examDate totalMarks passPercentage passFailEnabled passingMarks resultsPublished resultsPublishedAt totalQuestions status'
      )
      .sort({ submittedAt: -1, terminatedAt: -1, updatedAt: -1 })
      .lean(),
  ]);

  const exams = examsRaw.map((ex) => {
    const passFailEnabled = Boolean(ex.passFailEnabled);
    return {
      id: ex.externalId || String(ex._id),
      mongoId: String(ex._id),
      externalId: ex.externalId || String(ex._id),
      code: ex.code || '',
      title: ex.title,
      subject: ex.subject,
      examDate: ex.examDate || '',
      totalMarks: Number(ex.totalMarks || 0),
      passPercentage: Number(ex.passPercentage || 50),
      passFailEnabled,
      passingMarks:
        passFailEnabled && ex.passingMarks !== null && ex.passingMarks !== undefined
          ? Number(ex.passingMarks)
          : null,
      resultsPublished: Boolean(ex.resultsPublished),
      resultsPublishedAt: ex.resultsPublishedAt ? new Date(ex.resultsPublishedAt).toISOString() : null,
      totalQuestions: Number(ex.totalQuestions || 0),
      status: ex.status,
    };
  });

  const allSerialized = attemptsRaw.map(serializeResultRow);
  const searchLower = String(search || '').trim().toLowerCase();

  let filtered = allSerialized.filter((r) => {
    const matchExam =
      !examId ||
      examId === 'ALL' ||
      r.examId === examId ||
      r.examMongoId === examId ||
      r.examExternalId === examId;

    const isPass = r.passFailEnabled && r.attemptStatus !== 'TERMINATED' && r.passed === true;
    const isFail = r.attemptStatus === 'TERMINATED' || (r.passFailEnabled && r.passed === false);
    const matchResult =
      result === 'ALL' ||
      (result === 'PASS' && isPass) ||
      (result === 'FAIL' && isFail);

    const matchAttemptStatus =
      attemptStatus === 'ALL' || r.attemptStatus === attemptStatus;

    const matchSearch =
      !searchLower ||
      r.studentName.toLowerCase().includes(searchLower) ||
      r.registerNumber.toLowerCase().includes(searchLower) ||
      r.email.toLowerCase().includes(searchLower);

    return matchExam && matchResult && matchAttemptStatus && matchSearch;
  });

  if (sortMarks === 'desc') {
    filtered = [...filtered].sort(
      (a, b) => Number(b.obtainedMarks ?? -1) - Number(a.obtainedMarks ?? -1)
    );
  } else if (sortMarks === 'asc') {
    filtered = [...filtered].sort(
      (a, b) => Number(a.obtainedMarks ?? -1) - Number(b.obtainedMarks ?? -1)
    );
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const paginated = filtered.slice((safePage - 1) * safeLimit, safePage * safeLimit);

  return {
    exams,
    results: paginated,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
    },
  };
}

export async function getStudentOwnResults(
  studentId,
  { attemptModel = ExamAttempt } = {}
) {
  const attemptsRaw = await attemptModel
    .find({ studentId, status: { $in: ['Submitted', 'Terminated'] } })
    .populate('studentId', 'name email registerNumber')
    .populate(
      'examId',
      'title subject code externalId examDate totalMarks passPercentage passFailEnabled passingMarks resultsPublished resultsPublishedAt totalQuestions status'
    )
    .sort({ submittedAt: -1, terminatedAt: -1, updatedAt: -1 })
    .lean();

  return attemptsRaw.map(serializeStudentResultRow);
}

export async function decideReattempt(
  { attemptId, decision, durationMinutes },
  { attemptModel = ExamAttempt, io = null } = {}
) {
  if (!mongoose.Types.ObjectId.isValid(attemptId)) {
    throw new ApiError(400, 'Invalid attempt identifier.');
  }

  const attempt = await attemptModel.findById(attemptId);
  if (!attempt) {
    throw new ApiError(404, 'Attempt record not found.');
  }
  if (attempt.status !== 'Terminated') {
    throw new ApiError(400, 'Reattempt decisions apply only to terminated attempts.');
  }

  const now = new Date();
  if (decision === 'APPROVE') {
    if (attempt.reattemptStatus === 'Approved' || attempt.reattemptStatus === 'Used') {
      throw new ApiError(409, 'Reattempt has already been approved for this attempt.');
    }
    const mins = Math.max(5, Math.min(240, Number(durationMinutes) || 45));
    attempt.reattemptStatus = 'Approved';
    attempt.reattemptDurationMinutes = mins;
    attempt.events.push({
      type: 'REATTEMPT_APPROVED',
      label: `Admin approved retry (${mins} mins duration)`,
      timestamp: now,
    });
  } else {
    attempt.reattemptStatus = 'Rejected';
    attempt.events.push({
      type: 'REATTEMPT_REJECTED',
      label: 'Admin rejected retry permission',
      timestamp: now,
    });
  }

  attempt.lastActivityAt = now;
  await attempt.save();

  const populated = await attemptModel
    .findById(attempt._id)
    .populate('studentId', 'name email registerNumber')
    .populate('examId', 'title subject code externalId totalQuestions durationMinutes')
    .lean();

  const row = serializeAttemptRow(populated);
  io?.to('admin:monitoring').emit('monitoring:attempt_updated', row);
  io?.to(`student:${row.studentId}`).emit('student:reattempt_updated', {
    examId: row.examExternalId,
    attemptId: row.id,
    reattemptStatus: row.reattemptStatus,
    reattemptDurationMinutes: row.reattemptDurationMinutes,
  });

  return row;
}
