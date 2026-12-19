import { z } from 'zod';

const SAFE_AVATAR_PATTERN = /^(https?:\/\/|data:image\/(png|jpeg|jpg|webp);base64,)/i;

export const updateAdminProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Display name must be at least 2 characters.')
      .max(100, 'Display name cannot exceed 100 characters.'),
    avatarUrl: z
      .string()
      .trim()
      .max(500000, 'Profile photo payload is too large.')
      .refine((val) => val === '' || SAFE_AVATAR_PATTERN.test(val), {
        message: 'Profile photo must be an HTTP(S) URL or a valid PNG/JPEG/WEBP image.',
      })
      .optional()
      .default(''),
  })
  .strict();

export const changeAdminPasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters long.')
    .max(128, 'New password cannot exceed 128 characters.'),
});

export const updateStudentStatusSchema = z.object({
  active: z.boolean({ required_error: 'Active boolean status is required.' }),
});

export const syncExamSchema = z
  .object({
    externalId: z.string().trim().min(1).optional(),
    code: z.string().trim().max(40).optional().default(''),
    title: z.string().trim().min(2, 'Examination title is required.'),
    subject: z.string().trim().min(1, 'Subject is required.'),
    description: z.string().trim().optional().default(''),
    examDate: z.string().trim().optional().default(''),
    startTime: z.string().trim().optional().default(''),
    endTime: z.string().trim().optional().default(''),
    durationMinutes: z.number().int().min(1).max(480).optional().default(45),
    totalMarks: z.number().min(0).optional().default(0),
    passPercentage: z.number().min(0).max(100).optional().default(50),
    passFailEnabled: z.boolean().optional().default(false),
    passingMarks: z
      .number()
      .min(0, 'Passing marks must be greater than or equal to 0.')
      .nullable()
      .optional()
      .default(null),
    resultsPublished: z.boolean().optional().default(false),
    maxTabSwitches: z.number().int().min(1).max(20).optional().default(5),
    negativeMarkingEnabled: z.boolean().optional().default(false),
    negativeMarkValue: z.number().min(0).optional().default(0),
    questionIds: z.array(z.string()).optional().default([]),
    totalQuestions: z.number().int().min(0).optional().default(0),
    status: z.enum(['Draft', 'Published', 'Live', 'Completed', 'Cancelled']).optional().default('Draft'),
    startedAt: z.string().nullable().optional(),
    endedAt: z.string().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.passFailEnabled) {
      if (data.passingMarks === null || data.passingMarks === undefined || Number.isNaN(data.passingMarks)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['passingMarks'],
          message: 'Passing marks are required when Pass / Fail evaluation is enabled.',
        });
      } else if (data.passingMarks < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['passingMarks'],
          message: 'Passing marks must be greater than or equal to 0.',
        });
      } else if (data.passingMarks > Number(data.totalMarks || 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['passingMarks'],
          message: 'Passing marks cannot exceed total marks.',
        });
      }
    }
  });

export const publishResultsSchema = z.object({
  resultsPublished: z.boolean({ required_error: 'resultsPublished boolean status is required.' }),
});

export const reattemptDecisionSchema = z.object({
  durationMinutes: z.number().int().min(5).max(240).optional(),
});

export const startStudentAttemptSchema = z.object({
  examId: z.string().trim().min(1, 'Exam ID is required.'),
  examSnapshot: z
    .object({
      code: z.string().optional(),
      title: z.string().optional(),
      subject: z.string().optional(),
      durationMinutes: z.number().optional(),
      totalMarks: z.number().optional(),
      maxTabSwitches: z.number().optional(),
      totalQuestions: z.number().optional(),
      status: z.enum(['Draft', 'Published', 'Live', 'Completed', 'Cancelled']).optional(),
    })
    .optional()
    .default({}),
});

export const attemptEventSchema = z.object({
  answeredQuestionCount: z.number().int().min(0).optional(),
  totalQuestionCount: z.number().int().min(0).optional(),
  eventType: z.string().trim().max(60).optional(),
  label: z.string().trim().max(200).optional(),
  countsAsTabSwitch: z.boolean().optional().default(false),
  countsAsFocusLoss: z.boolean().optional().default(false),
  countsAsFullscreenExit: z.boolean().optional().default(false),
});

export const submitAttemptSchema = z.object({
  answeredQuestionCount: z.number().int().min(0).optional(),
  totalQuestionCount: z.number().int().min(0).optional(),
  resultRefId: z.string().trim().max(80).optional(),
  correctAnswers: z.number().int().min(0).optional(),
  wrongAnswers: z.number().int().min(0).optional(),
  unansweredQuestions: z.number().int().min(0).optional(),
  obtainedMarks: z.number().min(0).optional(),
  maxMarks: z.number().min(0).optional(),
  percentage: z.number().min(0).max(100).optional(),
  passed: z.boolean().nullable().optional(),
  attemptStatus: z.enum(['SUBMITTED', 'TERMINATED']).optional(),
  isTermination: z.boolean().optional(),
  terminationReason: z.string().trim().max(250).optional().nullable(),
  tabSwitchCount: z.number().int().min(0).optional(),
  fullscreenExitCount: z.number().int().min(0).optional(),
});

export const syncResultBackfillSchema = z.object({
  backendAttemptId: z.string().trim().optional().nullable(),
  examId: z.string().trim().min(1),
  resultRefId: z.string().trim().max(80).optional(),
  correctAnswers: z.number().int().min(0),
  wrongAnswers: z.number().int().min(0),
  unansweredQuestions: z.number().int().min(0),
  obtainedMarks: z.number().min(0),
  maxMarks: z.number().min(0),
  percentage: z.number().min(0).max(100),
  passed: z.boolean().nullable().optional().default(null),
  attemptStatus: z.enum(['SUBMITTED', 'TERMINATED']).optional().default('SUBMITTED'),
});

export const updateStudentOwnProfileSchema = z
  .object({
    registerNumber: z
      .string({ required_error: 'Register Number is required.' })
      .trim()
      .min(1, 'Register Number cannot be empty.')
      .max(20, 'Register Number cannot exceed 20 characters.'),
  })
  .strict();
