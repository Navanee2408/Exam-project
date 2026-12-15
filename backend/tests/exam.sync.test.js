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
  deleteAdminExam,
  findOrCreateExamByRef,
  listAdminExams,
  listPublishedStudentExams,
} from '../src/services/monitoringService.js';

const TEST_JWT_SECRET = 'test-exam-sync-jwt-secret';

function makeObjectId() {
  return new mongoose.Types.ObjectId().toHexString();
}

function attachSortLean(items) {
  let list = [...items];
  return {
    sort() {
      return this;
    },
    async lean() {
      return list;
    },
    then(resolve, reject) {
      return Promise.resolve(list).then(resolve, reject);
    },
  };
}

function createInMemoryExamStore() {
  const exams = [];

  function wrapExam(doc) {
    return {
      ...doc,
      async save() {
        const idx = exams.findIndex((e) => String(e._id) === String(this._id));
        if (idx >= 0) exams[idx] = this;
        return this;
      },
      toSummary() {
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

  function matchExam(ex, filter = {}) {
    if (filter._id && String(ex._id) !== String(filter._id)) return false;
    if (filter.externalId && ex.externalId !== filter.externalId) return false;
    if (filter.status?.$nin && filter.status.$nin.includes(ex.status)) return false;
    if (typeof filter.status === 'string' && ex.status !== filter.status) return false;
    if (filter.$or) {
      const ok = filter.$or.some((cond) => matchExam(ex, cond));
      if (!ok) return false;
    }
    return true;
  }

  return {
    docs: exams,
    find(query = {}) {
      const matched = exams.filter((ex) => matchExam(ex, query));
      return attachSortLean([...matched].reverse());
    },
    async findById(id) {
      return exams.find((ex) => String(ex._id) === String(id)) || null;
    },
    async findOne(query = {}) {
      return exams.find((ex) => matchExam(ex, query)) || null;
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
    async findOneAndDelete(filter = {}) {
      const idx = exams.findIndex((ex) => matchExam(ex, filter));
      if (idx < 0) return null;
      const [removed] = exams.splice(idx, 1);
      return removed;
    },
  };
}

describe('Exam Database Sync & Authorization API', () => {
  let server;
  let baseUrl;
  let adminToken;
  let studentToken;
  let examModel;

  before(async () => {
    examModel = createInMemoryExamStore();
    const adminId = makeObjectId();
    const studentId = makeObjectId();

    const usersById = new Map([
      [adminId, { id: adminId, email: 'admin@tce.edu', role: 'ADMIN', name: 'TCE Admin', active: true }],
      [studentId, { id: studentId, email: 'stu@student.tce.edu.in', role: 'STUDENT', name: 'Student', active: true }],
    ]);

    adminToken = signAuthToken({ userId: adminId, email: 'admin@tce.edu', role: 'ADMIN' }, TEST_JWT_SECRET);
    studentToken = signAuthToken({ userId: studentId, email: 'stu@student.tce.edu.in', role: 'STUDENT' }, TEST_JWT_SECRET);

    const authMiddleware = (req, _res, next) => {
      try {
        const header = req.headers.authorization || '';
        if (!header.startsWith('Bearer ')) {
          const err = new Error('Authentication required.');
          err.statusCode = 401;
          throw err;
        }
        const payload = verifyAuthToken(header.slice(7), TEST_JWT_SECRET);
        const user = usersById.get(String(payload.sub));
        if (!user) {
          const err = new Error('User not found.');
          err.statusCode = 401;
          throw err;
        }
        req.user = user;
        next();
      } catch (err) {
        if (!err.statusCode) err.statusCode = 401;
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
          listExamsFn: () => listAdminExams({ examModel }),
          syncExamFn: (ref, snapshot, opts) => findOrCreateExamByRef(ref, snapshot, { ...opts, examModel }),
          deleteExamFn: (ref) => deleteAdminExam(ref, { examModel }),
        }),
      })
    );
    app.use(
      '/api/student',
      createStudentExamRouter({
        authMiddleware,
        roleMiddleware: authorizeRole('STUDENT'),
        controller: createStudentExamController({
          listExamsFn: () => listPublishedStudentExams({ examModel }),
        }),
      })
    );
    app.use(notFound);
    app.use(errorHandler);

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}/api`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('rejects unauthenticated and student requests to admin exam endpoints', async () => {
    const unauth = await fetch(`${baseUrl}/admin/exams`);
    assert.equal(unauth.status, 401);

    const asStudent = await fetch(`${baseUrl}/admin/exams`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(asStudent.status, 403);
  });

  it('returns an empty list when the MongoDB Exam collection has zero exams', async () => {
    const res = await fetch(`${baseUrl}/admin/exams`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.deepEqual(body.exams, []);
  });

  it('syncs, lists, updates, filters for students, and deletes exams authoritatively', async () => {
    const draftSync = await fetch(`${baseUrl}/admin/exams/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        externalId: 'EXM-2026-1001',
        code: '22CS510',
        title: 'Computer Networks Unit Test',
        subject: 'Computer Networks',
        examDate: '2026-12-20',
        startTime: '10:00',
        endTime: '11:00',
        durationMinutes: 60,
        totalMarks: 20,
        passPercentage: 50,
        maxTabSwitches: 5,
        negativeMarkingEnabled: true,
        negativeMarkValue: 0.25,
        questionIds: ['Q-1', 'Q-2'],
        totalQuestions: 2,
        status: 'Draft',
      }),
    });
    const draftBody = await draftSync.json();
    assert.equal(draftSync.status, 200);
    assert.equal(draftBody.exam.status, 'Draft');
    assert.deepEqual(draftBody.exam.questionIds, ['Q-1', 'Q-2']);

    // Draft exam should appear in admin /exams, NOT in student /exams
    const adminList1 = await fetch(`${baseUrl}/admin/exams`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminBody1 = await adminList1.json();
    assert.equal(adminBody1.exams.length, 1);

    const studentList1 = await fetch(`${baseUrl}/student/exams`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    const studentBody1 = await studentList1.json();
    assert.equal(studentBody1.exams.length, 0);

    // Publish exam -> now visible to students as Published
    await fetch(`${baseUrl}/admin/exams/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        externalId: 'EXM-2026-1001',
        title: 'Computer Networks Unit Test',
        subject: 'Computer Networks',
        totalQuestions: 2,
        totalMarks: 20,
        questionIds: ['Q-1', 'Q-2'],
        status: 'Published',
      }),
    });

    const studentList2 = await fetch(`${baseUrl}/student/exams`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    const studentBody2 = await studentList2.json();
    assert.equal(studentBody2.exams.length, 1);
    assert.equal(studentBody2.exams[0].status, 'Published');

    // Delete exam -> removed from DB
    const delRes = await fetch(`${baseUrl}/admin/exams/EXM-2026-1001`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delRes.status, 200);

    const adminList2 = await fetch(`${baseUrl}/admin/exams`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminBody2 = await adminList2.json();
    assert.deepEqual(adminBody2.exams, []);
  });
});
