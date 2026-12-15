import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { createAuthController } from '../src/controllers/authController.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { notFound } from '../src/middleware/notFound.js';
import { createAuthRouter } from '../src/routes/authRoutes.js';
import { authenticateStudentWithGoogle } from '../src/services/googleAuthService.js';
import { verifyAuthToken } from '../src/services/jwtService.js';

function createInMemoryUserModel(seedUsers = []) {
  const docs = seedUsers.map((u, idx) => ({
    _id: u._id || `usr-${idx + 1}`,
    name: u.name,
    email: u.email.toLowerCase(),
    role: u.role || 'STUDENT',
    registerNumber: u.registerNumber || '',
    googleSub: u.googleSub,
    avatarUrl: u.avatarUrl || '',
    avatarInitials: u.avatarInitials || '',
    authProvider: u.authProvider || 'GOOGLE',
    emailVerified: Boolean(u.emailVerified),
    active: u.active !== false,
    lastLoginAt: u.lastLoginAt || null,
    async save() {
      return this;
    },
    toPublicProfile() {
      return {
        id: String(this._id),
        name: this.name,
        email: this.email,
        role: this.role,
        registerNumber: this.registerNumber,
        avatarUrl: this.avatarUrl,
        avatarInitials: this.avatarInitials,
        active: this.active,
        emailVerified: this.emailVerified,
        lastLoginAt: this.lastLoginAt ? new Date(this.lastLoginAt).toISOString() : null,
      };
    },
  }));

  return {
    docs,
    async findOne(query) {
      if (query.$or) {
        return (
          docs.find((d) =>
            query.$or.some(
              (cond) =>
                (cond.email && d.email === cond.email) ||
                (cond.googleSub && d.googleSub === cond.googleSub)
            )
          ) || null
        );
      }
      return docs.find((d) => d.email === query.email) || null;
    },
    async findById(id) {
      return docs.find((d) => String(d._id) === String(id)) || null;
    },
    async create(payload) {
      const created = {
        _id: `usr-${docs.length + 1}`,
        ...payload,
        async save() {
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
            active: Boolean(this.active),
            emailVerified: Boolean(this.emailVerified),
            lastLoginAt: this.lastLoginAt ? new Date(this.lastLoginAt).toISOString() : null,
          };
        },
      };
      docs.push(created);
      return created;
    },
  };
}

const TEST_GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
const TEST_JWT_SECRET = 'test-only-ephemeral-signing-key';

describe('Google OAuth Student Authentication', () => {
  it('rejects requests when GOOGLE_CLIENT_ID is missing', async () => {
    const model = createInMemoryUserModel();
    await assert.rejects(
      () =>
        authenticateStudentWithGoogle(
          { idToken: 'valid.looking.token' },
          {
            googleClientId: '',
            jwtSecret: TEST_JWT_SECRET,
            userModel: model,
            verifyTokenFn: async () => ({ email: 'a@student.tce.edu.in', email_verified: true }),
          }
        ),
      (err) => err.statusCode === 500 && /GOOGLE_CLIENT_ID/.test(err.message)
    );
  });

  it('rejects unverified Google accounts (email_verified !== true)', async () => {
    const model = createInMemoryUserModel();
    await assert.rejects(
      () =>
        authenticateStudentWithGoogle(
          { idToken: 'valid.looking.token' },
          {
            googleClientId: TEST_GOOGLE_CLIENT_ID,
            jwtSecret: TEST_JWT_SECRET,
            userModel: model,
            verifyTokenFn: async () => ({
              email: 'student.22cs@student.tce.edu.in',
              email_verified: false,
              sub: 'google-sub-1',
            }),
          }
        ),
      (err) => err.statusCode === 403 && /verified/i.test(err.message)
    );
  });

  it('rejects emails not ending with @student.tce.edu.in', async () => {
    const model = createInMemoryUserModel();
    for (const badEmail of ['student@gmail.com', 'admin@tce.edu', 'user@student.tce.edu.in.evil.com']) {
      await assert.rejects(
        () =>
          authenticateStudentWithGoogle(
            { idToken: 'valid.looking.token' },
            {
              googleClientId: TEST_GOOGLE_CLIENT_ID,
              jwtSecret: TEST_JWT_SECRET,
              userModel: model,
              verifyTokenFn: async () => ({
                email: badEmail,
                email_verified: true,
                sub: 'google-sub-2',
              }),
            }
          ),
        (err) => err.statusCode === 403 && /@student\.tce\.edu\.in/.test(err.message)
      );
    }
  });

  it('rejects deactivated student records', async () => {
    const model = createInMemoryUserModel([
      {
        _id: 'stu-inactive',
        name: 'Inactive Student',
        email: 'inactive.22cs@student.tce.edu.in',
        role: 'STUDENT',
        active: false,
      },
    ]);

    await assert.rejects(
      () =>
        authenticateStudentWithGoogle(
          { idToken: 'valid.looking.token' },
          {
            googleClientId: TEST_GOOGLE_CLIENT_ID,
            jwtSecret: TEST_JWT_SECRET,
            userModel: model,
            verifyTokenFn: async () => ({
              email: 'inactive.22cs@student.tce.edu.in',
              email_verified: true,
              sub: 'google-sub-inactive',
            }),
          }
        ),
      (err) => err.statusCode === 403 && /deactivated/i.test(err.message)
    );
  });

  it('creates new student, updates on subsequent login, and issues valid JWT', async () => {
    const model = createInMemoryUserModel();

    const firstLogin = await authenticateStudentWithGoogle(
      { idToken: 'valid.looking.token' },
      {
        googleClientId: TEST_GOOGLE_CLIENT_ID,
        jwtSecret: TEST_JWT_SECRET,
        userModel: model,
        verifyTokenFn: async () => ({
          email: 'Aravindhan.22cs@student.tce.edu.in',
          email_verified: true,
          hd: 'student.tce.edu.in',
          name: 'Aravindhan Sundaram',
          picture: 'https://example.com/avatar.png',
          sub: 'google-sub-101',
        }),
      }
    );

    assert.equal(firstLogin.success, true);
    assert.equal(firstLogin.role, 'STUDENT');
    assert.equal(firstLogin.authMethod, 'GOOGLE_OAUTH');
    assert.equal(firstLogin.user.email, 'aravindhan.22cs@student.tce.edu.in');
    assert.equal(firstLogin.user.avatarInitials, 'AS');
    assert.equal(model.docs.length, 1);

    // Pre-populate registerNumber on existing doc and ensure second login updates rather than duplicates
    model.docs[0].registerNumber = '22C001';
    const firstLoginAt = firstLogin.user.lastLoginAt;
    await new Promise((r) => setTimeout(r, 15));

    const secondLogin = await authenticateStudentWithGoogle(
      { idToken: 'valid.looking.token' },
      {
        googleClientId: TEST_GOOGLE_CLIENT_ID,
        jwtSecret: TEST_JWT_SECRET,
        userModel: model,
        verifyTokenFn: async () => ({
          email: 'aravindhan.22cs@student.tce.edu.in',
          email_verified: true,
          hd: 'student.tce.edu.in',
          name: 'Aravindhan S',
          sub: 'google-sub-101',
        }),
      }
    );

    assert.equal(model.docs.length, 1);
    assert.equal(secondLogin.user.registerNumber, '22C001');
    assert.equal(secondLogin.user.name, 'Aravindhan S');
    assert.notEqual(secondLogin.user.lastLoginAt, firstLoginAt);
    assert.equal('passwordHash' in secondLogin.user, false);

    const decoded = verifyAuthToken(secondLogin.token, TEST_JWT_SECRET);
    assert.equal(decoded.sub, secondLogin.user.id);
    assert.equal(decoded.email, 'aravindhan.22cs@student.tce.edu.in');
    assert.equal(decoded.role, 'STUDENT');
  });

  it('prevents admin accounts from logging in via student Google endpoint', async () => {
    const model = createInMemoryUserModel([
      {
        _id: 'adm-1',
        name: 'Admin User',
        email: 'admin.22cs@student.tce.edu.in',
        role: 'ADMIN',
        active: true,
      },
    ]);

    await assert.rejects(
      () =>
        authenticateStudentWithGoogle(
          { idToken: 'valid.looking.token' },
          {
            googleClientId: TEST_GOOGLE_CLIENT_ID,
            jwtSecret: TEST_JWT_SECRET,
            userModel: model,
            verifyTokenFn: async () => ({
              email: 'admin.22cs@student.tce.edu.in',
              email_verified: true,
              hd: 'student.tce.edu.in',
              sub: 'google-sub-adm',
            }),
          }
        ),
      (err) => err.statusCode === 403
    );
  });

  describe('HTTP routes /api/auth/google and /api/auth/me', () => {
    let server;
    let baseUrl;
    const model = createInMemoryUserModel();

    before(
      () =>
        new Promise((resolve) => {
          const testApp = express();
          testApp.use(express.json());

          const controller = createAuthController({
            authenticateGoogleFn: ({ idToken }) =>
              authenticateStudentWithGoogle(
                { idToken },
                {
                  googleClientId: TEST_GOOGLE_CLIENT_ID,
                  jwtSecret: TEST_JWT_SECRET,
                  userModel: model,
                  verifyTokenFn: async (token) => {
                    if (token === 'invalid-google-token-value') {
                      throw new Error('Wrong number of segments in token');
                    }
                    return {
                      email: 'meenakshi.22cs@student.tce.edu.in',
                      email_verified: true,
                      hd: 'student.tce.edu.in',
                      name: 'Meenakshi Karthikeyan',
                      sub: 'google-sub-202',
                    };
                  },
                }
              ),
          });

          const fakeAuth = async (req, _res, next) => {
            try {
              const header = req.headers.authorization || '';
              if (!header.startsWith('Bearer ')) {
                const err = new Error('Authentication token is required.');
                err.statusCode = 401;
                throw err;
              }
              const decoded = verifyAuthToken(header.slice(7), TEST_JWT_SECRET);
              const u = await model.findById(decoded.sub);
              req.user = u.toPublicProfile();
              return next();
            } catch (err) {
              return next(err);
            }
          };

          testApp.use(
            '/api/auth',
            createAuthRouter({ controller, authMiddleware: fakeAuth })
          );
          testApp.use(notFound);
          testApp.use(errorHandler);

          server = http.createServer(testApp);
          server.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            baseUrl = `http://127.0.0.1:${port}`;
            resolve();
          });
        })
    );

    after(
      () =>
        new Promise((resolve) => {
          server.close(resolve);
        })
    );

    it('returns 400 when idToken is missing', async () => {
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.success, false);
    });

    it('returns 401 when Google rejects the token', async () => {
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: 'invalid-google-token-value' }),
      });
      assert.equal(res.status, 401);
      const body = await res.json();
      assert.equal(body.success, false);
    });

    it('ignores spoofed email/role in body, never leaks secrets, and rejects invalid JWT on /api/auth/me', async () => {
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: 'valid.google.id.token',
          email: 'spoofed.other@student.tce.edu.in',
          role: 'ADMIN',
        }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.success, true);
      assert.equal(body.role, 'STUDENT');
      assert.equal(body.user.role, 'STUDENT');
      assert.equal(body.user.email, 'meenakshi.22cs@student.tce.edu.in');
      assert.equal(JSON.stringify(body).includes(TEST_JWT_SECRET), false);
      assert.equal('passwordHash' in body.user, false);

      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${body.token}` },
      });
      assert.equal(meRes.status, 200);
      const meBody = await meRes.json();
      assert.equal(meBody.user.email, 'meenakshi.22cs@student.tce.edu.in');

      const badJwtRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: 'Bearer invalid.jwt.token' },
      });
      assert.equal(badJwtRes.status, 401);
    });
  });
});
