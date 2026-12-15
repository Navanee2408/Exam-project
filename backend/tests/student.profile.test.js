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
import { getStudentRegisterDirectory, listStudents } from '../src/services/adminStudentService.js';
import { signAuthToken, verifyAuthToken } from '../src/services/jwtService.js';
import {
  getStudentOwnProfile,
  updateStudentRegisterNumber,
} from '../src/services/studentProfileService.js';

const TEST_JWT_SECRET = 'test-student-profile-jwt-secret';

function makeObjectId() {
  return new mongoose.Types.ObjectId().toHexString();
}

function attachChain(items) {
  return {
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
}

function createMemoryStore() {
  const users = [];
  const attempts = [];

  function wrapUser(doc) {
    return {
      ...doc,
      async save() {
        const conflict = users.find(
          (u) =>
            String(u._id) !== String(this._id) &&
            u.role === 'STUDENT' &&
            this.registerNumber &&
            u.registerNumber === this.registerNumber
        );
        if (conflict) {
          const err = new Error('Duplicate register number');
          err.code = 11000;
          throw err;
        }
        const idx = users.findIndex((u) => String(u._id) === String(this._id));
        if (idx >= 0) users[idx] = this;
        return this;
      },
      toPublicProfile() {
        const cleanReg = (this.registerNumber || '').trim();
        return {
          id: String(this._id),
          name: this.name,
          email: this.email,
          role: this.role,
          registerNumber: cleanReg,
          profileCompleted: Boolean(cleanReg),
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

  function matchUser(u, query = {}) {
    if (query._id) {
      if (typeof query._id === 'object' && query._id.$ne) {
        if (String(u._id) === String(query._id.$ne)) return false;
      } else if (String(u._id) !== String(query._id)) {
        return false;
      }
    }
    if (query.role && u.role !== query.role) return false;
    if (query.registerNumber !== undefined && u.registerNumber !== query.registerNumber) {
      return false;
    }
    return true;
  }

  const userModel = {
    docs: users,
    findOne(query = {}) {
      const found = users.find((u) => matchUser(u, query)) || null;
      const p = Promise.resolve(found);
      p.select = () => Promise.resolve(found);
      return p;
    },
    findById(id) {
      const found = users.find((u) => String(u._id) === String(id)) || null;
      const p = Promise.resolve(found);
      p.select = () => Promise.resolve(found);
      return p;
    },
    find(query = {}) {
      return attachChain(users.filter((u) => matchUser(u, query)));
    },
    async countDocuments(query = {}) {
      return users.filter((u) => matchUser(u, query)).length;
    },
    async create(payload) {
      const doc = wrapUser({
        _id: payload._id || makeObjectId(),
        createdAt: new Date(),
        registerNumber: '',
        active: true,
        ...payload,
      });
      users.push(doc);
      return doc;
    },
  };

  const attemptModel = {
    docs: attempts,
    find() {
      const populated = attempts.map((a) => ({
        ...a,
        studentId: users.find((u) => String(u._id) === String(a.studentId)) || a.studentId,
      }));
      return attachChain(populated);
    },
    async create(payload) {
      const doc = { _id: payload._id || makeObjectId(), ...payload };
      attempts.push(doc);
      return doc;
    },
  };

  return { userModel, attemptModel };
}

describe('Student Profile & Register Number Management API', () => {
  let server;
  let baseUrl;
  let store;
  let student1;
  let student2;
  let adminUser;
  let student1Token;
  let student2Token;
  let adminToken;
  let attempt1;

  before(async () => {
    store = createMemoryStore();
    const { userModel, attemptModel } = store;

    adminUser = await userModel.create({
      name: 'Exam Admin',
      email: 'admin@tce.edu',
      role: 'ADMIN',
      authProvider: 'LOCAL',
    });
    student1 = await userModel.create({
      name: 'Navaneethapandi S',
      email: 'navanee@student.tce.edu.in',
      role: 'STUDENT',
      registerNumber: '',
    });
    student2 = await userModel.create({
      name: 'Divyadharshini R',
      email: 'divya@student.tce.edu.in',
      role: 'STUDENT',
      registerNumber: '22CS019',
    });

    attempt1 = await attemptModel.create({
      studentId: student1._id,
      examId: makeObjectId(),
      attemptNumber: 1,
      status: 'Submitted',
    });

    student1Token = signAuthToken(
      { userId: String(student1._id), email: student1.email, role: 'STUDENT' },
      TEST_JWT_SECRET
    );
    student2Token = signAuthToken(
      { userId: String(student2._id), email: student2.email, role: 'STUDENT' },
      TEST_JWT_SECRET
    );
    adminToken = signAuthToken(
      { userId: String(adminUser._id), email: adminUser.email, role: 'ADMIN' },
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
      '/api/student',
      createStudentExamRouter({
        authMiddleware,
        roleMiddleware: authorizeRole('STUDENT'),
        controller: createStudentExamController({
          getProfileFn: (id) => getStudentOwnProfile(id, { userModel }),
          updateProfileFn: (id, data) => updateStudentRegisterNumber(id, data, { userModel }),
        }),
      })
    );
    app.use(
      '/api/admin',
      createAdminRouter({
        authMiddleware,
        roleMiddleware: authorizeRole('ADMIN'),
        controller: createAdminController({
          listStudentsFn: (q) => listStudents(q, { userModel }),
          getRegisterDirectoryFn: () =>
            getStudentRegisterDirectory({ userModel, attemptModel }),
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

  it('rejects empty and invalid register numbers', async () => {
    const emptyRes = await fetch(`${baseUrl}/student/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${student1Token}`,
      },
      body: JSON.stringify({ registerNumber: '   ' }),
    });
    assert.equal(emptyRes.status, 400);

    const invalidCharRes = await fetch(`${baseUrl}/student/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${student1Token}`,
      },
      body: JSON.stringify({ registerNumber: '22CS-001!' }),
    });
    assert.equal(invalidCharRes.status, 400);
  });

  it('prevents students from modifying name, email, role, or another student profile via studentId', async () => {
    const tamperRole = await fetch(`${baseUrl}/student/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${student1Token}`,
      },
      body: JSON.stringify({
        registerNumber: '0022101',
        role: 'ADMIN',
      }),
    });
    assert.equal(tamperRole.status, 400);

    const tamperStudentId = await fetch(`${baseUrl}/student/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${student1Token}`,
      },
      body: JSON.stringify({
        studentId: String(student2._id),
        registerNumber: '0022101',
      }),
    });
    assert.equal(tamperStudentId.status, 400);

    const tamperNameEmail = await fetch(`${baseUrl}/student/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${student1Token}`,
      },
      body: JSON.stringify({
        name: 'Changed Name',
        email: 'changed@student.tce.edu.in',
        registerNumber: '0022101',
      }),
    });
    assert.equal(tamperNameEmail.status, 400);
  });

  it('rejects duplicate register numbers assigned to another student', async () => {
    const dupRes = await fetch(`${baseUrl}/student/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${student1Token}`,
      },
      body: JSON.stringify({ registerNumber: '22cs019' }),
    });
    assert.equal(dupRes.status, 409);
  });

  it('allows a student to add and later update their registerNumber while preserving leading zeros', async () => {
    // Add registerNumber with leading zeros and surrounding spaces
    const addRes = await fetch(`${baseUrl}/student/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${student1Token}`,
      },
      body: JSON.stringify({ registerNumber: '  0022101  ' }),
    });
    const added = await addRes.json();
    assert.equal(addRes.status, 200);
    assert.equal(added.user.registerNumber, '0022101');
    assert.equal(added.user.profileCompleted, true);
    assert.equal(added.user.name, 'Navaneethapandi S');
    assert.equal(added.user.email, 'navanee@student.tce.edu.in');
    assert.equal(added.user.role, 'STUDENT');

    // Update registerNumber later
    const updateRes = await fetch(`${baseUrl}/student/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${student1Token}`,
      },
      body: JSON.stringify({ registerNumber: '0022105' }),
    });
    const updated = await updateRes.json();
    assert.equal(updateRes.status, 200);
    assert.equal(updated.user.registerNumber, '0022105');

    // Student 2's registerNumber remains untouched
    assert.equal(student2.registerNumber, '22CS019');
  });

  it('exposes updated register numbers to Admin Student Management and ExamAttempt.studentId directory', async () => {
    const stuRes = await fetch(`${baseUrl}/admin/students`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const stuBody = await stuRes.json();
    assert.equal(stuRes.status, 200);
    const navanee = stuBody.students.find((s) => s.email === 'navanee@student.tce.edu.in');
    assert.equal(navanee.registerNumber, '0022105');
    assert.equal(navanee.profileCompleted, true);

    const dirRes = await fetch(`${baseUrl}/admin/students/register-directory`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const dirBody = await dirRes.json();
    assert.equal(dirRes.status, 200);
    assert.equal(dirBody.byAttemptId[String(attempt1._id)].registerNumber, '0022105');

    // Students cannot read admin directory
    const forbidden = await fetch(`${baseUrl}/admin/students/register-directory`, {
      headers: { Authorization: `Bearer ${student2Token}` },
    });
    assert.equal(forbidden.status, 403);
  });
});
