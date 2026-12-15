import { Router } from 'express';
import { studentExamController } from '../controllers/studentExamController.js';
import { authenticate, authorizeRole } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  attemptEventSchema,
  startStudentAttemptSchema,
  submitAttemptSchema,
  syncResultBackfillSchema,
  updateStudentOwnProfileSchema,
} from '../validators/adminValidator.js';

export function createStudentExamRouter({
  controller = studentExamController,
  authMiddleware = authenticate,
  roleMiddleware = authorizeRole('STUDENT'),
} = {}) {
  const router = Router();
  router.use(authMiddleware, roleMiddleware);

  router.get('/exams', controller.getExams);
  router.get('/profile', controller.getProfile);
  router.put(
    '/profile',
    validateRequest(updateStudentOwnProfileSchema),
    controller.updateProfile
  );

  router.post(
    '/attempts/start',
    validateRequest(startStudentAttemptSchema),
    controller.startAttempt
  );
  router.post(
    '/attempts/:attemptId/event',
    validateRequest(attemptEventSchema),
    controller.recordEvent
  );
  router.post(
    '/attempts/:attemptId/submit',
    validateRequest(submitAttemptSchema),
    controller.submitAttempt
  );
  router.get('/results', controller.getResults);
  router.post(
    '/results/sync',
    validateRequest(syncResultBackfillSchema),
    controller.syncResult
  );

  return router;
}

export default createStudentExamRouter();
