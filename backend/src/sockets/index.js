import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ExamAttempt } from '../models/ExamAttempt.js';
import { User } from '../models/User.js';
import { verifyAuthToken } from '../services/jwtService.js';
import {
  recordStudentAttemptEvent,
  submitStudentAttempt,
} from '../services/monitoringService.js';

export function extractSocketToken(handshake = {}) {
  const authToken = handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.trim().replace(/^Bearer\s+/i, '');
  }
  const header = handshake.headers?.authorization || '';
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

export function createSocketAuthMiddleware({
  verifyTokenFn = verifyAuthToken,
  userModel = User,
} = {}) {
  return async function socketAuthMiddleware(socket, next) {
    try {
      const token = extractSocketToken(socket.handshake);
      if (!token) {
        return next(new Error('Authentication required for Socket.IO connection.'));
      }

      const payload = verifyTokenFn(token);
      if (!payload?.sub) {
        return next(new Error('Invalid authentication token.'));
      }

      const user = await userModel.findById(payload.sub);
      if (!user || !user.active) {
        return next(new Error('Account is inactive or not found.'));
      }

      socket.data.user =
        typeof user.toPublicProfile === 'function' ? user.toPublicProfile() : user;
      return next();
    } catch {
      return next(new Error('Invalid or expired Socket.IO authentication token.'));
    }
  };
}

export function initSocketServer(httpServer, deps = {}) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use(createSocketAuthMiddleware(deps));

  io.on('connection', (socket) => {
    const user = socket.data.user;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    if (user.role === 'ADMIN') {
      socket.join('admin:monitoring');
      logger.info({ socketId: socket.id, userId: user.id }, 'Admin joined monitoring room');
    } else if (user.role === 'STUDENT') {
      socket.join(`student:${user.id}`);
      logger.info({ socketId: socket.id, userId: user.id }, 'Student connected to monitoring socket');
    }

    socket.on('exam:join', ({ attemptId } = {}) => {
      if (user.role !== 'STUDENT' || !attemptId) return;
      socket.data.activeAttemptId = String(attemptId);
    });

    socket.on('exam:activity_event', async (payload = {}) => {
      if (user.role !== 'STUDENT') return;
      const targetAttemptId = payload.attemptId || socket.data.activeAttemptId;
      if (!targetAttemptId) return;
      try {
        await recordStudentAttemptEvent(
          {
            studentId: user.id,
            attemptId: targetAttemptId,
            answeredQuestionCount: payload.answeredQuestionCount,
            totalQuestionCount: payload.totalQuestionCount,
            eventType: payload.eventType,
            label: payload.label,
            countsAsTabSwitch: Boolean(payload.countsAsTabSwitch),
            countsAsFocusLoss: Boolean(payload.countsAsFocusLoss),
            countsAsFullscreenExit: Boolean(payload.countsAsFullscreenExit),
          },
          { io }
        );
      } catch (err) {
        logger.warn({ err: err.message, attemptId: targetAttemptId }, 'Socket activity event ignored');
      }
    });

    socket.on('exam:submit', async (payload = {}) => {
      if (user.role !== 'STUDENT') return;
      const targetAttemptId = payload.attemptId || socket.data.activeAttemptId;
      if (!targetAttemptId) return;
      try {
        await submitStudentAttempt(
          {
            studentId: user.id,
            attemptId: targetAttemptId,
            answeredQuestionCount: payload.answeredQuestionCount,
            totalQuestionCount: payload.totalQuestionCount,
          },
          { io }
        );
        socket.data.activeAttemptId = null;
      } catch (err) {
        logger.warn({ err: err.message, attemptId: targetAttemptId }, 'Socket submit event ignored');
      }
    });

    socket.on('disconnect', async () => {
      const attemptId = socket.data.activeAttemptId;
      if (user.role === 'STUDENT' && attemptId) {
        try {
          const attempt = await ExamAttempt.findOne({ _id: attemptId, studentId: user.id });
          if (attempt && ['Active', 'Warning', 'Final Warning'].includes(attempt.status)) {
            await recordStudentAttemptEvent(
              {
                studentId: user.id,
                attemptId,
                eventType: 'SOCKET_DISCONNECTED',
                label: 'Student connection interrupted',
              },
              { io }
            );
            await ExamAttempt.updateOne(
              { _id: attemptId, status: { $in: ['Active', 'Warning', 'Final Warning'] } },
              { $set: { status: 'Disconnected', lastActivityAt: new Date() } }
            );
            const updated = await ExamAttempt.findById(attemptId)
              .populate('studentId', 'name email registerNumber')
              .populate('examId', 'title subject code externalId totalQuestions durationMinutes')
              .lean();
            if (updated) {
              io.to('admin:monitoring').emit('monitoring:attempt_updated', {
                id: String(updated._id),
                studentId: String(updated.studentId?._id || updated.studentId),
                studentName: updated.studentId?.name || 'Student',
                studentEmail: updated.studentId?.email || '',
                registerNumber: updated.studentId?.registerNumber || '',
                examId: String(updated.examId?._id || updated.examId),
                examExternalId: updated.examId?.externalId || String(updated.examId?._id || updated.examId),
                examName: updated.examId?.title || 'Examination',
                attemptNumber: updated.attemptNumber,
                startedAt: updated.startedAt ? new Date(updated.startedAt).toISOString() : null,
                submittedAt: updated.submittedAt ? new Date(updated.submittedAt).toISOString() : null,
                status: updated.status,
                effectiveStatus: updated.status,
                answeredQuestionCount: updated.answeredQuestionCount || 0,
                totalQuestionCount: updated.totalQuestionCount || 0,
                tabSwitchCount: updated.tabSwitchCount || 0,
                lastActivityAt: updated.lastActivityAt ? new Date(updated.lastActivityAt).toISOString() : null,
              });
            }
          }
        } catch (err) {
          logger.warn({ err: err.message }, 'Failed to mark attempt disconnected');
        }
      }
    });
  });

  return io;
}
