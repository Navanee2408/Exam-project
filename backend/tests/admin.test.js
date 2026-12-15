import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import express from 'express';
import mongoose from 'mongoose';
import { createAdminController } from '../src/controllers/adminController.js';
import { createAuthController } from '../src/controllers/authController.js';
import { authorizeRole } from '../src/middleware/authMiddleware.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { notFound } from '../src/middleware/notFound.js';
import { createAdminRouter } from '../src/routes/adminRoutes.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import {
  changeAdminPassword,
  getAdminProfile,
  initializeSingleAdmin,
  loginAdmin,
  updateAdminProfile,
} from '../src/services/adminAuthService.js';
import {
  listStudents,
  setStudentActiveStatus,
} from '../src/services/adminStudentService.js';
import { signAuthToken, verifyAuthToken } from '../src/services/jwtService.js';
import {
  getAdminExamResults,
  getExamParticipationOverview,
} from '../src/services/monitoringService.js';
import { createSocketAuthMiddleware } from '../src/sockets/index.js';

const TEST_JWT_SECRET = 'test-only-admin-jwt-secret-key';

function makeObjectId() {
  return new mongoose.Types.ObjectId().toHexString();
}

function attachQueryHelpers(items) {
  const chain = {
    _items: [...items],
    select() {
      return this;
    },
    sort() {
      return this;
    },
    skip(n) {
      this._items = this._items.slice(n);
      return this;
    },
    limit(n) {
      this._items = this._items.slice(0, n);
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
  return chain;
}

function createInMemoryModels() {
  const users = [];
  const exams = [];
  const attempts = [];

  function wrapUser(doc) {
    return {
      ...doc,
      async save() {
        const idx = users.findIndex((u) => String(u._id) === String(this._id));
        if (idx >= 0) users[idx] = this;
        return this;
      },
      toPublicProfile() {
        return {
          id: String(this._id),
          name: this.name,
          email: this.email,
          role: this.role,
          registerNumber: this.registerNumber || '',
          avatarUrl: this.avatarUrl || '',
          avatarInitials: this.avatarInitials || '',
          authProvider: this.authProvider || 'GOOGLE',
          active: Boolean(this.active),
          emailVerified: Boolean(this.emailVerified),
          lastLoginAt: this.lastLoginAt ? new Date(this.lastLoginAt).toISOString() : null,
          createdAt: this.createdAt ? new Date(this.createdAt).toISOString() : null,
        };
      },
    };
  }

  function matchUserFilter(u, query = {}) {
    if (query._id && String(u._id) !== String(query._id)) return false;
    if (query.role && u.role !== query.role) return false;
    if (query.email && u.email !== query.email.toLowerCase()) return false;
    if (typeof query.active === 'boolean' && Boolean(u.active) !== query.active) return false;
    if (query.$or) {
      const matched = query.$or.some((cond) => {
        if (cond.name instanceof RegExp) return cond.name.test(u.name);
        if (cond.email instanceof RegExp) return cond.email.test(u.email);
        if (cond.registerNumber instanceof RegExp) {
          return cond.registerNumber.test(u.registerNumber || '');
        }
        return false;
      });
      if (!matched) return false;
    }
    return true;
  }

  const userModel = {
    docs: users,
    findOne(query = {}) {
      const found = users.find((u) => matchUserFilter(u, query)) || null;
      const promise = Promise.resolve(found);
      promise.select = () => Promise.resolve(found);
      return promise;
    },
    findById(id) {
      const found = users.find((u) => String(u._id) === String(id)) || null;
      const promise = Promise.resolve(found);
      promise.select = () => Promise.resolve(found);
      return promise;
    },
    find(query = {}) {
      const matched = users.filter((u) => matchUserFilter(u, query));
      return attachQueryHelpers(matched);
    },
    async countDocuments(query = {}) {
      return users.filter((u) => matchUserFilter(u, query)).length;
    },
    async create(payload) {
      const created = wrapUser({
        _id: payload._id || makeObjectId(),
        createdAt: new Date(),
        ...payload,
        email: payload.email.toLowerCase(),
      });
      users.push(created);
      return created;
    },
  };

  const examModel = {
    docs: exams,
    find(query = {}) {
      const matched = exams.filter((e) => !query.status || e.status === query.status);
      return attachQueryHelpers(matched);
    },
    async create(payload) {
      const doc = { _id: payload._id || makeObjectId(), createdAt: new Date(), ...payload };
      exams.push(doc);
      return doc;
    },
  };

  const attemptModel = {
    docs: attempts,
    find(query = {}) {
      const matched = attempts
        .filter((a) => {
          if (query.studentId && String(a.studentId?._id || a.studentId) !== String(query.studentId)) {
            return false;
          }
          if (query.status?.$in && !query.status.$in.includes(a.status)) {
            return false;
          }
          return true;
        })
        .map((a) => ({
          ...a,
          studentId: users.find((u) => String(u._id) === String(a.studentId)) || a.studentId,
          examId: exams.find((e) => String(e._id) === String(a.examId)) || a.examId,
        }));
      return attachQueryHelpers(matched);
    },
    async create(payload) {
      const doc = { _id: payload._id || makeObjectId(), createdAt: new Date(), ...payload };
      attempts.push(doc);
      return doc;
    },
  };

  return { userModel, examModel, attemptModel };
}

describe('Single Admin Authentication, Management & Monitoring', () => {
  it('enforces exactly ONE admin account during initialization', async () => {
    const { userModel } = createInMemoryModels();

    const first = await initializeSingleAdmin(
      {
        adminEmail: 'coe@tce.edu',
        adminPassword: 'AdminStrongPassword!1',
        adminName: 'TCE Controller of Examinations',
      },
      { userModel }
    );
    assert.equal(first.created, true);
    assert.equal(first.admin.role, 'ADMIN');
    assert.equal(first.admin.passwordHash, undefined);

    const savedAdmin = userModel.docs.find((u) => u.role === 'ADMIN');
    const originalHash = savedAdmin.passwordHash;
    assert.ok(originalHash && originalHash !== 'AdminStrongPassword!1');
    assert.equal(await bcrypt.compare('AdminStrongPassword!1', originalHash), true);

    // Idempotent second call does not create another admin or overwrite password
    const second = await initializeSingleAdmin(
      {
        adminEmail: 'otheradmin@tce.edu',
        adminPassword: 'AdminStrongPassword!2',
        throwIfExists: false,
      },
      { userModel }
    );
    assert.equal(second.created, false);
    assert.equal(
      userModel.docs.filter((u) => u.role === 'ADMIN').length,
      1
    );
    assert.equal(savedAdmin.passwordHash, originalHash);
    assert.equal(savedAdmin.email, 'coe@tce.edu');

    // Explicit throwIfExists throws 409 conflict
    await assert.rejects(
      () =>
        initializeSingleAdmin(
          {
            adminEmail: 'otheradmin@tce.edu',
            adminPassword: 'AdminStrongPassword!2',
            throwIfExists: true,
          },
          { userModel }
        ),
      (err) => err.statusCode === 409
    );
  });

  it('prevents initializing an admin on an existing student email', async () => {
    const { userModel } = createInMemoryModels();
    await userModel.create({
      name: 'Student One',
      email: 'student1@student.tce.edu.in',
      role: 'STUDENT',
      emailVerified: true,
    });

    await assert.rejects(
      () =>
        initializeSingleAdmin(
          {
            adminEmail: 'student1@student.tce.edu.in',
            adminPassword: 'AdminStrongPassword!1',
          },
          { userModel }
        ),
      (err) => err.statusCode === 409
    );
  });

  describe('HTTP routes, role protection, student pagination, profile, monitoring & Socket.IO auth', () => {
    let server;
    let baseUrl;
    let models;
    let adminToken;
    let studentToken;
    let studentId1;
    let studentId2;

    before(async () => {
      models = createInMemoryModels();
      const { userModel, examModel, attemptModel } = models;

      // Seed single admin
      const seeded = await initializeSingleAdmin(
        {
          adminEmail: 'coe@tce.edu',
          adminPassword: 'InitialAdminPass!9',
          adminName: 'Controller of Examinations',
        },
        { userModel }
      );

      // Seed 3 Google students (student1, student2, student3)
      const stu1 = await userModel.create({
        name: 'Ananya Ramanathan',
        email: 'ananya.r@student.tce.edu.in',
        registerNumber: '22C001',
        role: 'STUDENT',
        authProvider: 'GOOGLE',
        googleSub: 'sub-1',
        emailVerified: true,
        active: true,
        lastLoginAt: new Date(),
      });
      const stu2 = await userModel.create({
        name: 'Karthik Sundaram',
        email: 'karthik.s@student.tce.edu.in',
        registerNumber: '22C002',
        role: 'STUDENT',
        authProvider: 'GOOGLE',
        googleSub: 'sub-2',
        emailVerified: true,
        active: true,
        lastLoginAt: new Date(),
      });
      await userModel.create({
        name: 'Meera Krishnan',
        email: 'meera.k@student.tce.edu.in',
        registerNumber: '22C003',
        role: 'STUDENT',
        authProvider: 'GOOGLE',
        googleSub: 'sub-3',
        emailVerified: true,
        active: true,
      });

      studentId1 = String(stu1._id);
      studentId2 = String(stu2._id);

      // Seed 1 exam with ONLY 1 student actively attempting (stu2 logged in but did NOT start)
      const exam = await examModel.create({
        title: 'Operating Systems Mid-Term',
        subject: 'Operating Systems',
        totalQuestions: 20,
        status: 'Live',
        durationMinutes: 45,
        maxTabSwitches: 5,
      });

      await attemptModel.create({
        studentId: stu1._id,
        examId: exam._id,
        attemptNumber: 1,
        status: 'Active',
        startedAt: new Date(),
        answeredQuestionCount: 7,
        totalQuestionCount: 20,
        tabSwitchCount: 1,
        lastActivityAt: new Date(),
      });

      adminToken = signAuthToken(
        { userId: seeded.admin.id, email: seeded.admin.email, role: 'ADMIN' },
        TEST_JWT_SECRET
      );
      studentToken = signAuthToken(
        { userId: studentId1, email: stu1.email, role: 'STUDENT' },
        TEST_JWT_SECRET
      );

      const authMiddleware = async (req, _res, next) => {
        try {
          const header = req.headers.authorization || '';
          if (!header.startsWith('Bearer ')) {
            const err = new Error('Authentication required.');
            err.statusCode = 401;
            throw err;
          }
          const payload = verifyAuthToken(header.slice(7), TEST_JWT_SECRET);
          const user = await userModel.findById(payload.sub);
          if (!user || !user.active) {
            const err = new Error('Account inactive.');
            err.statusCode = 403;
            throw err;
          }
          req.user = user.toPublicProfile();
          next();
        } catch (err) {
          if (!err.statusCode) err.statusCode = 401;
          next(err);
        }
      };

      const app = express();
      app.use(express.json());
      app.use(
        '/api/auth',
        createAuthRouter({
          controller: createAuthController({
            loginAdminFn: ({ email, password }) =>
              loginAdmin(
                { email, password },
                {
                  userModel,
                  comparePasswordFn: bcrypt.compare,
                  signTokenFn: (p) => signAuthToken(p, TEST_JWT_SECRET),
                }
              ),
          }),
          authMiddleware,
        })
      );
      app.use(
        '/api/admin',
        createAdminRouter({
          authMiddleware,
          roleMiddleware: authorizeRole('ADMIN'),
          controller: createAdminController({
            getProfileFn: (id) => getAdminProfile(id, { userModel }),
            updateProfileFn: (id, data) => updateAdminProfile(id, data, { userModel }),
            changePasswordFn: (id, data) => changeAdminPassword(id, data, { userModel }),
            listStudentsFn: (q) => listStudents(q, { userModel }),
            setStudentStatusFn: (id, active) =>
              setStudentActiveStatus(id, active, { userModel }),
            getMonitoringFn: (q) =>
              getExamParticipationOverview(q, { examModel, attemptModel, userModel }),
            getResultsFn: (q) =>
              getAdminExamResults(q, { examModel, attemptModel }),
          }),
        })
      );
      app.use(notFound);
      app.use(errorHandler);

      await new Promise((resolve) => {
        server = http.createServer(app).listen(0, '127.0.0.1', () => {
          const { port } = server.address();
          baseUrl = `http://127.0.0.1:${port}/api`;
          resolve();
        });
      });
    });

    after(async () => {
      await new Promise((resolve) => server.close(resolve));
    });

    it('rejects invalid admin password and student login attempts', async () => {
      const badPw = await fetch(`${baseUrl}/auth/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'coe@tce.edu', password: 'WrongPassword!' }),
      });
      assert.equal(badPw.status, 401);

      const stuAttempt = await fetch(`${baseUrl}/auth/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'ananya.r@student.tce.edu.in',
          password: 'InitialAdminPass!9',
        }),
      });
      assert.equal(stuAttempt.status, 401);
    });

    it('logs in single admin and issues ADMIN JWT without passwordHash', async () => {
      const res = await fetch(`${baseUrl}/auth/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'coe@tce.edu',
          password: 'InitialAdminPass!9',
        }),
      });
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.role, 'ADMIN');
      assert.equal(body.user.email, 'coe@tce.edu');
      assert.equal(body.user.passwordHash, undefined);
      assert.ok(body.token);
    });

    it('blocks student role and unauthenticated requests from every admin endpoint', async () => {
      const unauth = await fetch(`${baseUrl}/admin/students`);
      assert.equal(unauth.status, 401);

      for (const path of ['/admin/students', '/admin/profile', '/admin/monitoring']) {
        const res = await fetch(`${baseUrl}${path}`, {
          headers: { Authorization: `Bearer ${studentToken}` },
        });
        assert.equal(res.status, 403);
      }
    });

    it('supports student listing, search, pagination, and status toggle without leaking private fields', async () => {
      const res = await fetch(`${baseUrl}/admin/students?page=1&limit=2`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.students.length, 2);
      assert.equal(body.counts.totalRegisteredStudents, 3);
      assert.equal(body.pagination.totalPages, 2);
      body.students.forEach((s) => {
        assert.equal(s.passwordHash, undefined);
        assert.equal(s.googleSub, undefined);
      });

      const searchRes = await fetch(`${baseUrl}/admin/students?search=karthik`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const searchBody = await searchRes.json();
      assert.equal(searchBody.students.length, 1);
      assert.equal(searchBody.students[0].email, 'karthik.s@student.tce.edu.in');

      const toggleRes = await fetch(`${baseUrl}/admin/students/${studentId2}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ active: false }),
      });
      const toggleBody = await toggleRes.json();
      assert.equal(toggleRes.status, 200);
      assert.equal(toggleBody.student.active, false);
    });

    it('allows admin profile display name & photo updates while blocking email/role changes', async () => {
      const forbiddenEmailChange = await fetch(`${baseUrl}/admin/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: 'Controller Updated',
          email: 'hacker@tce.edu',
          role: 'ADMIN',
        }),
      });
      assert.equal(forbiddenEmailChange.status, 400);

      const updated = await fetch(`${baseUrl}/admin/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: 'Dr. R. Subramanian',
          avatarUrl: 'https://tce.edu/images/admin-avatar.png',
        }),
      });
      const body = await updated.json();
      assert.equal(updated.status, 200);
      assert.equal(body.profile.name, 'Dr. R. Subramanian');
      assert.equal(body.profile.email, 'coe@tce.edu');
      assert.equal(body.profile.avatarUrl, 'https://tce.edu/images/admin-avatar.png');
    });

    it('verifies current password before changing admin password and accepts new password on login', async () => {
      const wrongCurrent = await fetch(`${baseUrl}/admin/profile/password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          currentPassword: 'WrongCurrentPassword',
          newPassword: 'UpdatedAdminPass!2026',
        }),
      });
      assert.equal(wrongCurrent.status, 401);

      const changed = await fetch(`${baseUrl}/admin/profile/password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          currentPassword: 'InitialAdminPass!9',
          newPassword: 'UpdatedAdminPass!2026',
        }),
      });
      assert.equal(changed.status, 200);

      const loginNew = await fetch(`${baseUrl}/auth/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'coe@tce.edu',
          password: 'UpdatedAdminPass!2026',
        }),
      });
      assert.equal(loginNew.status, 200);
    });

    it('computes exam participation counts strictly from attempt records (not started students excluded from writing)', async () => {
      const res = await fetch(`${baseUrl}/admin/monitoring`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.summary.totalRegisteredStudents, 3);
      assert.equal(body.summary.startedCount, 1);
      assert.equal(body.summary.notStartedCount, 2);
      assert.equal(body.summary.currentlyWritingCount, 1);
      assert.equal(body.attempts.length, 1);
      assert.equal(body.attempts[0].answeredQuestionCount, 7);
      assert.equal(body.attempts[0].totalQuestionCount, 20);
      assert.equal(body.attempts[0].correctOption, undefined);
    });

    it('enforces JWT authentication on Socket.IO connections', async () => {
      const middleware = createSocketAuthMiddleware({
        verifyTokenFn: (t) => verifyAuthToken(t, TEST_JWT_SECRET),
        userModel: models.userModel,
      });

      // Missing token rejected
      await new Promise((resolve) => {
        middleware({ handshake: { auth: {} }, data: {} }, (err) => {
          assert.ok(err instanceof Error);
          resolve();
        });
      });

      // Invalid token rejected
      await new Promise((resolve) => {
        middleware({ handshake: { auth: { token: 'invalid.jwt.token' } }, data: {} }, (err) => {
          assert.ok(err instanceof Error);
          resolve();
        });
      });

      // Valid active ADMIN JWT accepted
      const socket = { handshake: { auth: { token: adminToken } }, data: {} };
      await new Promise((resolve) => {
        middleware(socket, (err) => {
          assert.equal(err, undefined);
          assert.equal(socket.data.user.role, 'ADMIN');
          resolve();
        });
      });
    });

    it('returns submitted results for multiple exams including externalId and Mongo _id filtering', async () => {
      const examA = await models.examModel.create({
        externalId: 'EXM-ALPHA-1',
        title: 'Algorithm Design I',
        subject: 'DAA',
        totalQuestions: 1,
        totalMarks: 1,
        status: 'Completed',
      });
      const examB = await models.examModel.create({
        externalId: 'EXM-BETA-2',
        title: 'Algorithm Design II',
        subject: 'DAA2',
        totalQuestions: 2,
        totalMarks: 2,
        status: 'Cancelled',
      });

      await models.attemptModel.create({
        studentId: studentId1,
        examId: examA._id,
        attemptNumber: 1,
        status: 'Submitted',
        submittedAt: new Date(),
        answeredQuestionCount: 1,
        totalQuestionCount: 1,
        correctAnswers: 1,
        wrongAnswers: 0,
        unansweredQuestions: 0,
        obtainedMarks: 1,
        maxMarks: 1,
        percentage: 100,
        passed: true,
        attemptResultStatus: 'SUBMITTED',
      });
      await models.attemptModel.create({
        studentId: studentId1,
        examId: examB._id,
        attemptNumber: 1,
        status: 'Submitted',
        submittedAt: new Date(),
        answeredQuestionCount: 2,
        totalQuestionCount: 2,
        correctAnswers: 2,
        wrongAnswers: 0,
        unansweredQuestions: 0,
        obtainedMarks: 2,
        maxMarks: 2,
        percentage: 100,
        passed: true,
        attemptResultStatus: 'SUBMITTED',
      });

      const allRes = await fetch(`${baseUrl}/admin/results`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const allBody = await allRes.json();
      assert.equal(allRes.status, 200);
      assert.equal(allBody.results.length, 2);

      // Filter by externalId for Exam B
      const byExternal = await fetch(`${baseUrl}/admin/results?examId=EXM-BETA-2`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const byExternalBody = await byExternal.json();
      assert.equal(byExternalBody.results.length, 1);
      assert.equal(byExternalBody.results[0].examTitle, 'Algorithm Design II');
      assert.equal(byExternalBody.results[0].obtainedMarks, 2);
      assert.equal(byExternalBody.results[0].registerNumber, '22C001');

      // Filter by Mongo _id for Exam B
      const byMongoId = await fetch(`${baseUrl}/admin/results/exams/${String(examB._id)}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const byMongoBody = await byMongoId.json();
      assert.equal(byMongoBody.results.length, 1);
      assert.equal(byMongoBody.results[0].examExternalId, 'EXM-BETA-2');
    });
  });
});
