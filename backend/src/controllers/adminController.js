import {
  changeAdminPassword,
  getAdminProfile,
  updateAdminProfile,
} from '../services/adminAuthService.js';
import {
  getStudentProfileById,
  getStudentRegisterDirectory,
  listStudents,
  setStudentActiveStatus,
} from '../services/adminStudentService.js';
import {
  decideReattempt,
  deleteAdminExam,
  findOrCreateExamByRef,
  getAdminExamResults,
  getAttemptDetailsById,
  getExamParticipationOverview,
  listAdminExams,
  setExamResultsPublication,
} from '../services/monitoringService.js';

export function createAdminController({
  getProfileFn = getAdminProfile,
  updateProfileFn = updateAdminProfile,
  changePasswordFn = changeAdminPassword,
  listStudentsFn = listStudents,
  getStudentByIdFn = getStudentProfileById,
  getRegisterDirectoryFn = getStudentRegisterDirectory,
  setStudentStatusFn = setStudentActiveStatus,
  listExamsFn = listAdminExams,
  syncExamFn = findOrCreateExamByRef,
  deleteExamFn = deleteAdminExam,
  setResultsPublicationFn = setExamResultsPublication,
  getMonitoringFn = getExamParticipationOverview,
  getResultsFn = getAdminExamResults,
  getAttemptDetailFn = getAttemptDetailsById,
  decideReattemptFn = decideReattempt,
} = {}) {
  return {
    async getProfile(req, res, next) {
      try {
        const profile = await getProfileFn(req.user.id);
        return res.status(200).json({ success: true, profile });
      } catch (err) {
        return next(err);
      }
    },

    async updateProfile(req, res, next) {
      try {
        const profile = await updateProfileFn(req.user.id, {
          name: req.body.name,
          avatarUrl: req.body.avatarUrl,
        });
        return res.status(200).json({
          success: true,
          message: 'Profile updated successfully.',
          profile,
        });
      } catch (err) {
        return next(err);
      }
    },

    async changePassword(req, res, next) {
      try {
        const result = await changePasswordFn(req.user.id, {
          currentPassword: req.body.currentPassword,
          newPassword: req.body.newPassword,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async getStudents(req, res, next) {
      try {
        const { search = '', status = 'all', page = 1, limit = 10 } = req.query;
        const data = await listStudentsFn({ search, status, page, limit });
        return res.status(200).json({ success: true, ...data });
      } catch (err) {
        return next(err);
      }
    },

    async getStudentDetail(req, res, next) {
      try {
        const data = await getStudentByIdFn(req.params.studentId);
        return res.status(200).json({ success: true, ...data });
      } catch (err) {
        return next(err);
      }
    },

    async getStudentRegisterDirectory(_req, res, next) {
      try {
        const directory = await getRegisterDirectoryFn();
        return res.status(200).json({ success: true, ...directory });
      } catch (err) {
        return next(err);
      }
    },

    async toggleStudentStatus(req, res, next) {
      try {
        const student = await setStudentStatusFn(req.params.studentId, req.body.active);
        return res.status(200).json({
          success: true,
          message: `Student account ${student.active ? 'activated' : 'deactivated'} successfully.`,
          student,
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

    async syncExam(req, res, next) {
      try {
        const exam = await syncExamFn(req.body.externalId, req.body, {
          adminId: req.user.id,
        });
        return res.status(200).json({
          success: true,
          exam: typeof exam.toSummary === 'function' ? exam.toSummary() : exam,
        });
      } catch (err) {
        return next(err);
      }
    },

    async deleteExam(req, res, next) {
      try {
        const exam = await deleteExamFn(req.params.examId);
        return res.status(200).json({
          success: true,
          message: 'Examination deleted successfully.',
          exam,
        });
      } catch (err) {
        return next(err);
      }
    },

    async setExamResultsPublication(req, res, next) {
      try {
        const exam = await setResultsPublicationFn(
          req.params.examId,
          req.body.resultsPublished
        );
        return res.status(200).json({
          success: true,
          message: exam.resultsPublished
            ? 'Results published to students.'
            : 'Results hidden from students.',
          exam,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getMonitoringOverview(req, res, next) {
      try {
        const { examId = 'ALL', status = 'ALL', search = '', page = 1, limit = 25 } = req.query;
        const data = await getMonitoringFn({ examId, status, search, page, limit });
        return res.status(200).json({ success: true, ...data });
      } catch (err) {
        return next(err);
      }
    },

    async getResults(req, res, next) {
      try {
        const {
          examId = 'ALL',
          search = '',
          result = 'ALL',
          attemptStatus = 'ALL',
          sortMarks = 'none',
          page = 1,
          limit = 50,
        } = req.query;
        const data = await getResultsFn({
          examId,
          search,
          result,
          attemptStatus,
          sortMarks,
          page,
          limit,
        });
        return res.status(200).json({ success: true, ...data });
      } catch (err) {
        return next(err);
      }
    },

    async getAttemptDetail(req, res, next) {
      try {
        const data = await getAttemptDetailFn(req.params.attemptId);
        return res.status(200).json({ success: true, ...data });
      } catch (err) {
        return next(err);
      }
    },

    async approveReattempt(req, res, next) {
      try {
        const io = req.app?.get('io') || null;
        const attempt = await decideReattemptFn(
          {
            attemptId: req.params.attemptId,
            decision: 'APPROVE',
            durationMinutes: req.body?.durationMinutes,
          },
          { io }
        );
        return res.status(200).json({
          success: true,
          message: 'Reattempt approved.',
          attempt,
        });
      } catch (err) {
        return next(err);
      }
    },

    async rejectReattempt(req, res, next) {
      try {
        const io = req.app?.get('io') || null;
        const attempt = await decideReattemptFn(
          {
            attemptId: req.params.attemptId,
            decision: 'REJECT',
          },
          { io }
        );
        return res.status(200).json({
          success: true,
          message: 'Reattempt rejected.',
          attempt,
        });
      } catch (err) {
        return next(err);
      }
    },
  };
}

export const adminController = createAdminController();
