import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import mongoose from 'mongoose';
import { createAdminController } from '../src/controllers/adminController.js';
import { createStudentExamController } from '../src/controllers/studentExamController.js';
import { authorizeRole } from '../src/middleware/authMiddleware.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { notFound } from '../src/middleware/notFound.js';
import { createAdminRouter } from '../src/routes/adminRoutes.js';
import { createStudentExamRouter } from '../src/routes/studentExamRoutes.js';
import { signAuthToken, verifyAuthToken } from '../src/services/jwtService.js';
import {
  backfillStudentAttemptResult,
  findOrCreateExamByRef,
  getAdminExamResults,
  getStudentOwnResults,
  setExamResultsPublication,
  startStudentAttempt,
  submitStudentAttempt,
} from '../src/services/monitoringService.js';

const TEST_JWT_SECRET = 'test-results-pub-passfail-secret';

function makeObjectId() {
  return new mongoose.Types.ObjectId().toHexString();
}

function attachChain(items) {
  return {
    _items: [...items],
    sort() {
      return this;
    },
    populate() {
      return this;
    },
    async lean() {
      return this._items;
    },
    then(resolve, reject) {
      return Promise.resolve(this._items).then(resolve, reject);
    },
  };
}

function createInMemoryStores() {
  const users = [];
  const exams = [];
  const attempts = [];

  function wrapExam(doc) {
    return {
      ...doc,
      async save() {
        const idx = exams.findIndex((e) => String(e._id) === String(this._id));
        if (idx >= 0) exams[idx] = this;
        return this;
      },
      toSummary() {
        const passFailEnabled = Boolean(this.passFailEnabled);
        return {
          id: this.externalId || String(this._id),
          mongoId: String(this._id),
          externalId: this.externalId || String(this._id),
          code: this.code || '',
          title: this.title,
          subject: this.subject,
          description: this.description || '',
          examDate: this.examDate || '',
          startTime: this.startTime || '',
          endTime: this.endTime || '',
          durationMinutes: Number(this.durationMinutes || 45),
          totalMarks: Number(this.totalMarks || 0),
          passPercentage: Number(this.passPercentage || 50),
          passFailEnabled,
          passingMarks:
            passFailEnabled && this.passingMarks !== null && this.passingMarks !== undefined
              ? Number(this.passingMarks)
              : null,
          resultsPublished: Boolean(this.resultsPublished),
          resultsPublishedAt: this.resultsPublishedAt
            ? new Date(this.resultsPublishedAt).toISOString()
            : null,
          maxTabSwitches: Number(this.maxTabSwitches || 5),
          negativeMarkingEnabled: Boolean(this.negativeMarkingEnabled),
          negativeMarkValue: Number(this.negativeMarkValue || 0),
          questionIds: Array.isArray(this.questionIds) ? this.questionIds : [],
          totalQuestions: Number(this.totalQuestions || 0),
          status: this.status,
          startedAt: this.startedAt ? new Date(this.startedAt).toISOString() : null,
          endedAt: this.endedAt ? new Date(this.endedAt).toISOString() : null,
          createdAt: this.createdAt ? new Date(this.createdAt).toISOString() : null,
        };
      },
    };
  }

  function wrapAttempt(doc) {
    return {
      ...doc,
      async save() {
        const idx = attempts.findIndex((a) => String(a._id) === String(this._id));
        if (idx >= 0) attempts[idx] = this;
        return this;
      },
    };
  }

  function matchExamFilter(ex, filter = {}) {
    if (filter._id && String(ex._id) !== String(filter._id)) return false;
    if (filter.externalId && ex.externalId !== filter.externalId) return false;
    if (filter.$or) {
      return filter.$or.some((sub) => matchExamFilter(ex, sub));
    }
    return true;
  }

  const userModel = {
    docs: users,
    async create(payload) {
      const doc = { _id: makeObjectId(), active: true, ...payload };
      users.push(doc);
      return doc;
    },
  };

  const examModel = {
    docs: exams,
    find() {
      return attachChain([...exams].reverse());
    },
    async findById(id) {
      return exams.find((e) => String(e._id) === String(id)) || null;
    },
    async findOne(filter = {}) {
      const found = exams.find((e) => matchExamFilter(e, filter)) || null;
      if (!found) return null;
      return found;
    },
    async create(payload) {
      const doc = wrapExam({
        _id: makeObjectId(),
        createdAt: new Date(),
        ...payload,
      });
      exams.push(doc);
      return doc;
    },
  };

  const attemptModel = {
    docs: attempts,
    find(query = {}) {
      const matched = attempts
        .filter((a) => {
          if (query.studentId && String(a.studentId) !== String(query.studentId)) return false;
          if (query.examId && String(a.examId) !== String(query.examId)) return false;
          if (query.status?.$in && !query.status.$in.includes(a.status)) return false;
          return true;
        })
        .map((a) => ({
          ...a,
          studentId: users.find((u) => String(u._id) === String(a.studentId)) || a.studentId,
          examId: exams.find((e) => String(e._id) === String(a.examId)) || a.examId,
        }));
      return attachChain(matched);
    },
    findById(id) {
      const raw = attempts.find((a) => String(a._id) === String(id)) || null;
      const hydrated = raw
        ? {
            ...raw,
            studentId: users.find((u) => String(u._id) === String(raw.studentId)) || raw.studentId,
            examId: exams.find((e) => String(e._id) === String(raw.examId)) || raw.examId,
          }
        : null;
      return {
        populate() {
          return this;
        },
        async lean() {
          return hydrated;
        },
      };
    },
    findOne(query = {}) {
      const matched = attempts.filter((a) => {
        if (query._id && String(a._id) !== String(query._id)) return false;
        if (query.studentId && String(a.studentId) !== String(query.studentId)) return false;
        if (query.examId && String(a.examId) !== String(query.examId)) return false;
        if (query.status?.$in && !query.status.$in.includes(a.status)) return false;
        return true;
      });
      const found = matched[0] || null;
      return {
        sort() {
          return Promise.resolve(found);
        },
        then(resolve, reject) {
          return Promise.resolve(found).then(resolve, reject);
        },
      };
    },
    async create(payload) {
      const doc = wrapAttempt({
        _id: makeObjectId(),
        createdAt: new Date(),
        events: [],
        ...payload,
      });
      attempts.push(doc);
      return doc;
    },
  };

  return { userModel, examModel, attemptModel };
}

describe('Admin-Controlled Result Publication & Optional Pass/Fail Backend Security', () => {
  let server;
  let baseUrl;
  let stores;
  let adminToken;
  let student1Token;
  let student2Token;
  let student1Id;
  let student2Id;

  before(async () => {
    stores = createInMemoryStores();
    const admin = await stores.userModel.create({
      name: 'Exam Controller',
      email: 'admin@tce.edu',
      role: 'ADMIN',
    });
    const stu1 = await stores.userModel.create({
      name: 'Arun Kumar',
      email: 'arun.k@student.tce.edu.in',
      registerNumber: '22C010',
      role: 'STUDENT',
    });
    const stu2 = await stores.userModel.create({
      name: 'Priya Dharshini',
      email: 'priya.d@student.tce.edu.in',
      registerNumber: '22C011',
      role: 'STUDENT',
    });
    student1Id = String(stu1._id);
    student2Id = String(stu2._id);

    const byId = new Map([
      [String(admin._id), { id: String(admin._id), email: admin.email, role: 'ADMIN', name: admin.name }],
      [student1Id, { id: student1Id, email: stu1.email, role: 'STUDENT', name: stu1.name }],
      [student2Id, { id: student2Id, email: stu2.email, role: 'STUDENT', name: stu2.name }],
    ]);

    adminToken = signAuthToken({ userId: String(admin._id), email: admin.email, role: 'ADMIN' }, TEST_JWT_SECRET);
    student1Token = signAuthToken({ userId: student1Id, email: stu1.email, role: 'STUDENT' }, TEST_JWT_SECRET);
    student2Token = signAuthToken({ userId: student2Id, email: stu2.email, role: 'STUDENT' }, TEST_JWT_SECRET);

    const authMiddleware = (req, _res, next) => {
      try {
        const hdr = req.headers.authorization || '';
        const payload = verifyAuthToken(hdr.slice(7), TEST_JWT_SECRET);
        req.user = byId.get(String(payload.sub));
        next();
      } catch {
        const err = new Error('Unauthorized');
        err.statusCode = 401;
        next(err);
      }
    };

    const app = express();
    app.use(express.json());
    app.use(
      '/api/admin',
      createAdminRouter({
        authMiddleware,
        roleMiddleware: authorizeRole('ADMIN'),
        controller: createAdminController({
          syncExamFn: (ref, snap, opts) =>
            findOrCreateExamByRef(ref, snap, { ...opts, examModel: stores.examModel }),
          setResultsPublicationFn: (ref, pub) =>
            setExamResultsPublication(ref, pub, { examModel: stores.examModel }),
          getResultsFn: (q) =>
            getAdminExamResults(q, {
              examModel: stores.examModel,
              attemptModel: stores.attemptModel,
            }),
        }),
      })
    );
    app.use(
      '/api/student',
      createStudentExamRouter({
        authMiddleware,
        roleMiddleware: authorizeRole('STUDENT'),
        controller: createStudentExamController({
          startAttemptFn: (args, opts) =>
            startStudentAttempt(args, {
              ...opts,
              examModel: stores.examModel,
              attemptModel: stores.attemptModel,
            }),
          submitAttemptFn: (args, opts) =>
            submitStudentAttempt(args, {
              ...opts,
              examModel: stores.examModel,
              attemptModel: stores.attemptModel,
            }),
          getResultsFn: (sid) =>
            getStudentOwnResults(sid, { attemptModel: stores.attemptModel }),
          backfillResultFn: (args) =>
            backfillStudentAttemptResult(args, {
              examModel: stores.examModel,
              attemptModel: stores.attemptModel,
            }),
        }),
      })
    );
    app.use(notFound);
    app.use(errorHandler);

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('defaults new exams to resultsPublished=false and passFailEnabled=false, and validates passingMarks', async () => {
    const createRes = await fetch(`${baseUrl}/admin/exams/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        externalId: 'EXM-PF-DEFAULT',
        title: 'Networks Quiz',
        subject: 'Computer Networks',
        totalMarks: 100,
        status: 'Live',
      }),
    });
    const createBody = await createRes.json();
    assert.equal(createRes.status, 200);
    assert.equal(createBody.exam.resultsPublished, false);
    assert.equal(createBody.exam.passFailEnabled, false);
    assert.equal(createBody.exam.passingMarks, null);

    // Invalid: passFailEnabled true with passingMarks > totalMarks
    const invalidHigh = await fetch(`${baseUrl}/admin/exams/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        externalId: 'EXM-PF-INVALID',
        title: 'Bad Exam',
        subject: 'Test',
        totalMarks: 50,
        passFailEnabled: true,
        passingMarks: 60,
        status: 'Draft',
      }),
    });
    assert.equal(invalidHigh.status, 400);

    // Invalid: passFailEnabled true without passingMarks
    const invalidMissing = await fetch(`${baseUrl}/admin/exams/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        externalId: 'EXM-PF-MISSING',
        title: 'Missing Passing',
        subject: 'Test',
        totalMarks: 50,
        passFailEnabled: true,
        passingMarks: null,
        status: 'Draft',
      }),
    });
    assert.equal(invalidMissing.status, 400);
  });

  it('withholds marks/percentage/PASS-FAIL from students until published, allows admin anytime, and hides again when unpublished', async () => {
    await fetch(`${baseUrl}/admin/exams/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        externalId: 'EXM-PUB-FLOW',
        title: 'Operating Systems Assessment',
        subject: 'OS',
        totalMarks: 100,
        passFailEnabled: true,
        passingMarks: 40,
        resultsPublished: false,
        status: 'Live',
      }),
    });

    // Student 1 starts & submits (65/100)
    const start1 = await fetch(`${baseUrl}/student/attempts/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student1Token}` },
      body: JSON.stringify({ examId: 'EXM-PUB-FLOW' }),
    });
    const start1Body = await start1.json();

    const submit1 = await fetch(`${baseUrl}/student/attempts/${start1Body.attempt.id}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student1Token}` },
      body: JSON.stringify({
        answeredQuestionCount: 10,
        totalQuestionCount: 10,
        correctAnswers: 7,
        wrongAnswers: 3,
        unansweredQuestions: 0,
        obtainedMarks: 65,
        maxMarks: 100,
        percentage: 65,
        attemptStatus: 'SUBMITTED',
      }),
    });
    const submit1Body = await submit1.json();
    assert.equal(submit1.status, 200);
    assert.equal(submit1Body.attempt.resultsPublished, false);
    assert.equal(
      submit1Body.attempt.submissionMessage,
      'Your examination has been submitted successfully. Results will be announced by the examination administrator.'
    );
    assert.equal('obtainedMarks' in submit1Body.attempt, false);
    assert.equal('percentage' in submit1Body.attempt, false);
    assert.equal('passed' in submit1Body.attempt, false);

    // Student 1 checks GET /student/results BEFORE publication -> ZERO marks/percentage/PASS-FAIL/answers
    const hiddenRes = await fetch(`${baseUrl}/student/results`, {
      headers: { Authorization: `Bearer ${student1Token}` },
    });
    const hiddenBody = await hiddenRes.json();
    assert.equal(hiddenRes.status, 200);
    const s1HiddenRow = hiddenBody.results.find((r) => r.examExternalId === 'EXM-PUB-FLOW');
    assert.equal(s1HiddenRow.resultsPublished, false);
    assert.equal('obtainedMarks' in s1HiddenRow, false);
    assert.equal('percentage' in s1HiddenRow, false);
    assert.equal('passed' in s1HiddenRow, false);
    assert.equal('correctAnswers' in s1HiddenRow, false);
    assert.equal('wrongAnswers' in s1HiddenRow, false);

    // Student cannot call admin publish or admin results endpoints
    const stuForbiddenPub = await fetch(`${baseUrl}/admin/exams/EXM-PUB-FLOW/results-publication`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student1Token}` },
      body: JSON.stringify({ resultsPublished: true }),
    });
    assert.equal(stuForbiddenPub.status, 403);

    // Admin CAN view full results BEFORE publication
    const adminBeforePub = await fetch(`${baseUrl}/admin/results?examId=EXM-PUB-FLOW`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminBeforeBody = await adminBeforePub.json();
    assert.equal(adminBeforeBody.results.length, 1);
    assert.equal(adminBeforeBody.results[0].obtainedMarks, 65);
    assert.equal(adminBeforeBody.results[0].passed, true);

    // Admin publishes results
    const pubRes = await fetch(`${baseUrl}/admin/exams/EXM-PUB-FLOW/results-publication`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ resultsPublished: true }),
    });
    assert.equal(pubRes.status, 200);

    // Student 1 now sees their own marks & PASS
    const stu1After = await fetch(`${baseUrl}/student/results`, {
      headers: { Authorization: `Bearer ${student1Token}` },
    });
    const stu1AfterBody = await stu1After.json();
    const s1PublishedRow = stu1AfterBody.results.find((r) => r.examExternalId === 'EXM-PUB-FLOW');
    assert.equal(s1PublishedRow.resultsPublished, true);
    assert.equal(s1PublishedRow.obtainedMarks, 65);
    assert.equal(s1PublishedRow.percentage, 65);
    assert.equal(s1PublishedRow.passed, true);

    // Student 2 NEVER sees Student 1's results
    const stu2After = await fetch(`${baseUrl}/student/results`, {
      headers: { Authorization: `Bearer ${student2Token}` },
    });
    const stu2Body = await stu2After.json();
    assert.equal(
      stu2Body.results.some((r) => r.studentId === student1Id),
      false
    );

    // Admin hides results again -> Student 1 loses mark access immediately
    await fetch(`${baseUrl}/admin/exams/EXM-PUB-FLOW/results-publication`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ resultsPublished: false }),
    });
    const stu1HiddenAgain = await fetch(`${baseUrl}/student/results`, {
      headers: { Authorization: `Bearer ${student1Token}` },
    });
    const stu1HiddenAgainBody = await stu1HiddenAgain.json();
    const rowHiddenAgain = stu1HiddenAgainBody.results.find((r) => r.examExternalId === 'EXM-PUB-FLOW');
    assert.equal(rowHiddenAgain.resultsPublished, false);
    assert.equal('obtainedMarks' in rowHiddenAgain, false);
    assert.equal('passed' in rowHiddenAgain, false);
  });

  it('evaluates exact boundary passingMarks (equal => PASS, below => FAIL), omits status when disabled, and preserves legacy compatibility', async () => {
    // Exam with Pass/Fail ON, passingMarks = 40
    await fetch(`${baseUrl}/admin/exams/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        externalId: 'EXM-BOUNDARY',
        title: 'DBMS Mid Exam',
        subject: 'DBMS',
        totalMarks: 100,
        passFailEnabled: true,
        passingMarks: 40,
        resultsPublished: true,
        status: 'Live',
      }),
    });

    // Student 1 scores exact 40 -> PASS
    const a1 = await fetch(`${baseUrl}/student/attempts/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student1Token}` },
      body: JSON.stringify({ examId: 'EXM-BOUNDARY' }),
    });
    const a1Body = await a1.json();
    await fetch(`${baseUrl}/student/attempts/${a1Body.attempt.id}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student1Token}` },
      body: JSON.stringify({
        obtainedMarks: 40,
        maxMarks: 100,
        percentage: 40,
        attemptStatus: 'SUBMITTED',
      }),
    });

    // Student 2 scores 32 -> FAIL
    const a2 = await fetch(`${baseUrl}/student/attempts/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student2Token}` },
      body: JSON.stringify({ examId: 'EXM-BOUNDARY' }),
    });
    const a2Body = await a2.json();
    await fetch(`${baseUrl}/student/attempts/${a2Body.attempt.id}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student2Token}` },
      body: JSON.stringify({
        obtainedMarks: 32,
        maxMarks: 100,
        percentage: 32,
        attemptStatus: 'SUBMITTED',
      }),
    });

    const boundaryAdminRes = await fetch(`${baseUrl}/admin/results?examId=EXM-BOUNDARY`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const boundaryAdminBody = await boundaryAdminRes.json();
    const s1Boundary = boundaryAdminBody.results.find((r) => r.studentId === student1Id);
    const s2Boundary = boundaryAdminBody.results.find((r) => r.studentId === student2Id);
    assert.equal(s1Boundary.passed, true);
    assert.equal(s2Boundary.passed, false);

    // Exam with Pass/Fail OFF -> passed must be null even if client tries sending passed=true
    await fetch(`${baseUrl}/admin/exams/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        externalId: 'EXM-NO-PF',
        title: 'Marks Only Quiz',
        subject: 'Algorithms',
        totalMarks: 100,
        passFailEnabled: false,
        resultsPublished: true,
        status: 'Live',
      }),
    });
    const a3 = await fetch(`${baseUrl}/student/attempts/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student1Token}` },
      body: JSON.stringify({ examId: 'EXM-NO-PF' }),
    });
    const a3Body = await a3.json();
    await fetch(`${baseUrl}/student/attempts/${a3Body.attempt.id}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student1Token}` },
      body: JSON.stringify({
        obtainedMarks: 75,
        maxMarks: 100,
        percentage: 75,
        passed: true,
        attemptStatus: 'SUBMITTED',
      }),
    });

    const stu1Results = await (
      await fetch(`${baseUrl}/student/results`, {
        headers: { Authorization: `Bearer ${student1Token}` },
      })
    ).json();
    const noPfRow = stu1Results.results.find((r) => r.examExternalId === 'EXM-NO-PF');
    assert.equal(noPfRow.passFailEnabled, false);
    assert.equal(noPfRow.obtainedMarks, 75);
    assert.equal(noPfRow.passed, null);

    // Legacy exam inserted directly without passFailEnabled / resultsPublished / passingMarks
    const legacyExam = await stores.examModel.create({
      externalId: 'EXM-LEGACY-OLD',
      title: 'Legacy Exam',
      subject: 'Maths',
      totalMarks: 50,
      status: 'Completed',
    });
    await stores.attemptModel.create({
      studentId: new mongoose.Types.ObjectId(student1Id),
      examId: legacyExam._id,
      attemptNumber: 1,
      status: 'Submitted',
      obtainedMarks: 40,
      maxMarks: 50,
      percentage: 80,
      passed: true,
      attemptResultStatus: 'SUBMITTED',
    });
    const legacyAdminRes = await (
      await fetch(`${baseUrl}/admin/results?examId=EXM-LEGACY-OLD`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).json();
    assert.equal(legacyAdminRes.results[0].resultsPublished, false);
    assert.equal(legacyAdminRes.results[0].passFailEnabled, false);
    assert.equal(legacyAdminRes.results[0].passed, null);
  });

  it('prevents students from creating or mutating Exam records via startStudentAttempt examSnapshot', async () => {
    await fetch(`${baseUrl}/admin/exams/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        externalId: 'EXM-IMMUTABLE-BY-STUDENT',
        title: 'Protected Official Title',
        subject: 'Computer Security',
        durationMinutes: 60,
        totalMarks: 100,
        passFailEnabled: true,
        passingMarks: 50,
        resultsPublished: false,
        status: 'Live',
      }),
    });

    const examCountBefore = stores.examModel.docs.length;

    // 1) Student attempts to overwrite exam fields via examSnapshot
    const startTamper = await fetch(`${baseUrl}/student/attempts/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student1Token}` },
      body: JSON.stringify({
        examId: 'EXM-IMMUTABLE-BY-STUDENT',
        examSnapshot: {
          title: 'Hacked Title',
          subject: 'Hacked Subject',
          durationMinutes: 1,
          totalMarks: 1,
          status: 'Completed',
          resultsPublished: true,
          passFailEnabled: false,
          passingMarks: 0,
        },
      }),
    });
    assert.equal(startTamper.status, 200);

    const examAfter = await stores.examModel.findOne({ externalId: 'EXM-IMMUTABLE-BY-STUDENT' });
    assert.equal(examAfter.title, 'Protected Official Title');
    assert.equal(examAfter.subject, 'Computer Security');
    assert.equal(examAfter.durationMinutes, 60);
    assert.equal(examAfter.totalMarks, 100);
    assert.equal(examAfter.status, 'Live');
    assert.equal(examAfter.resultsPublished, false);
    assert.equal(examAfter.passFailEnabled, true);
    assert.equal(examAfter.passingMarks, 50);

    // 2) Student attempts to auto-create a non-existent exam via examSnapshot -> 404 & no creation
    const startCreateAttempt = await fetch(`${baseUrl}/student/attempts/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student1Token}` },
      body: JSON.stringify({
        examId: 'EXM-FAKE-STUDENT-CREATED',
        examSnapshot: {
          title: 'Student Forged Exam',
          subject: 'Forged',
          totalMarks: 10,
          status: 'Live',
        },
      }),
    });
    assert.equal(startCreateAttempt.status, 404);
    assert.equal(stores.examModel.docs.length, examCountBefore);
  });
});
