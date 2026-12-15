import {
  backfillStudentAttemptResult,
  getStudentOwnResults,
  listPublishedStudentExams,
  recordStudentAttemptEvent,
  startStudentAttempt,
  submitStudentAttempt,
} from '../services/monitoringService.js';
import {
  getStudentOwnProfile,
  updateStudentRegisterNumber,
} from '../services/studentProfileService.js';

export function createStudentExamController({
  startAttemptFn = startStudentAttempt,
  recordEventFn = recordStudentAttemptEvent,
  submitAttemptFn = submitStudentAttempt,
  listExamsFn = listPublishedStudentExams,
  getResultsFn = getStudentOwnResults,
  backfillResultFn = backfillStudentAttemptResult,
  getProfileFn = getStudentOwnProfile,
  updateProfileFn = updateStudentRegisterNumber,
} = {}) {
  return {
    async getProfile(req, res, next) {
      try {
        const user = await getProfileFn(req.user.id);
        return res.status(200).json({ success: true, user });
      } catch (err) {
        return next(err);
      }
    },

    async updateProfile(req, res, next) {
      try {
        const user = await updateProfileFn(req.user.id, {
          registerNumber: req.body.registerNumber,
        });
        return res.status(200).json({
          success: true,
          message: 'Register Number saved successfully.',
          user,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getExams(_req, res, next) {
      try {
        const exams = await listExamsFn();
        return res.status(200).json({ success: true, exams });
      } catch (err) {
        return next(err);
      }
    },

    async startAttempt(req, res, next) {
      try {
        const io = req.app?.get('io') || null;
        const attempt = await startAttemptFn(
          {
            studentId: req.user.id,
            examId: req.body.examId,
            examSnapshot: req.body.examSnapshot,
          },
          { io }
        );
        return res.status(200).json({ success: true, attempt });
      } catch (err) {
        return next(err);
      }
    },

    async recordEvent(req, res, next) {
      try {
        const io = req.app?.get('io') || null;
        const attempt = await recordEventFn(
          {
            studentId: req.user.id,
            attemptId: req.params.attemptId,
            ...req.body,
          },
          { io }
        );
        return res.status(200).json({ success: true, attempt });
      } catch (err) {
        return next(err);
      }
    },

    async submitAttempt(req, res, next) {
      try {
        const io = req.app?.get('io') || null;
        const attempt = await submitAttemptFn(
          {
            studentId: req.user.id,
            attemptId: req.params.attemptId,
            ...req.body,
          },
          { io }
        );
        return res.status(200).json({ success: true, attempt });
      } catch (err) {
        return next(err);
      }
    },

    async getResults(req, res, next) {
      try {
        const results = await getResultsFn(req.user.id);
        return res.status(200).json({ success: true, results });
      } catch (err) {
        return next(err);
      }
    },

    async syncResult(req, res, next) {
      try {
        const outcome = await backfillResultFn({
          studentId: req.user.id,
          ...req.body,
        });
        return res.status(200).json({ success: true, ...outcome });
      } catch (err) {
        return next(err);
      }
    },
  };
}

export const studentExamController = createStudentExamController();
