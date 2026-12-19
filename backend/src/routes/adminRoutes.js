import { Router } from 'express';
import { adminController } from '../controllers/adminController.js';
import { authenticate, authorizeRole } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  changeAdminPasswordSchema,
  publishResultsSchema,
  reattemptDecisionSchema,
  syncExamSchema,
  updateAdminProfileSchema,
  updateStudentStatusSchema,
} from '../validators/adminValidator.js';

export function createAdminRouter({
  controller = adminController,
  authMiddleware = authenticate,
  roleMiddleware = authorizeRole('ADMIN'),
} = {}) {
  const router = Router();

  // Every route under /api/admin requires authenticated ADMIN role
  router.use(authMiddleware, roleMiddleware);

  // Admin Profile
  router.get('/profile', controller.getProfile);
  router.put('/profile', validateRequest(updateAdminProfileSchema), controller.updateProfile);
  router.put(
    '/profile/password',
    validateRequest(changeAdminPasswordSchema),
    controller.changePassword
  );

  // Student Management
  router.get('/students', controller.getStudents);
  router.get('/students/register-directory', controller.getStudentRegisterDirectory);
  router.get('/students/:studentId', controller.getStudentDetail);
  router.patch(
    '/students/:studentId/status',
    validateRequest(updateStudentStatusSchema),
    controller.toggleStudentStatus
  );

  // Exam CRUD, Sync, Results & Live Participation Monitoring
  router.get('/exams', controller.getExams);
  router.post('/exams/sync', validateRequest(syncExamSchema), controller.syncExam);
  router.patch(
    '/exams/:examId/results-publication',
    validateRequest(publishResultsSchema),
    controller.setExamResultsPublication
  );
  router.delete('/exams/:examId', controller.deleteExam);
  router.get('/results', controller.getResults);
  router.get('/results/exams/:examId', (req, res, next) => {
    req.query.examId = req.params.examId;
    return controller.getResults(req, res, next);
  });
  router.get('/monitoring', controller.getMonitoringOverview);
  router.get('/monitoring/attempts/:attemptId', controller.getAttemptDetail);
  router.post(
    '/monitoring/attempts/:attemptId/reattempt/approve',
    validateRequest(reattemptDecisionSchema),
    controller.approveReattempt
  );
  router.post('/monitoring/attempts/:attemptId/reattempt/reject', controller.rejectReattempt);

  return router;
}

export default createAdminRouter();
