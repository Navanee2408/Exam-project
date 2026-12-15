import mongoose from 'mongoose';

const attemptEventSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      trim: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const examAttemptSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    examId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Exam',
      required: true,
      index: true,
    },
    attemptNumber: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    status: {
      type: String,
      enum: [
        'Active',
        'Warning',
        'Final Warning',
        'Terminated',
        'Submitted',
        'Disconnected',
        'Reattempt Approved',
      ],
      default: 'Active',
      index: true,
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    terminatedAt: {
      type: Date,
      default: null,
    },
    terminationReason: {
      type: String,
      trim: true,
      default: '',
    },
    reattemptStatus: {
      type: String,
      enum: ['None', 'Pending', 'Approved', 'Rejected', 'Used'],
      default: 'None',
    },
    reattemptDurationMinutes: {
      type: Number,
      default: null,
    },
    answeredQuestionCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalQuestionCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    tabSwitchCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    focusLossCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    fullscreenExitCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    events: {
      type: [attemptEventSchema],
      default: [],
    },
    resultRefId: {
      type: String,
      trim: true,
      default: '',
    },
    correctAnswers: {
      type: Number,
      default: null,
    },
    wrongAnswers: {
      type: Number,
      default: null,
    },
    unansweredQuestions: {
      type: Number,
      default: null,
    },
    obtainedMarks: {
      type: Number,
      default: null,
    },
    maxMarks: {
      type: Number,
      default: null,
    },
    percentage: {
      type: Number,
      default: null,
    },
    passed: {
      type: Boolean,
      default: null,
    },
    attemptResultStatus: {
      type: String,
      enum: ['SUBMITTED', 'TERMINATED', ''],
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

examAttemptSchema.index({ examId: 1, studentId: 1, attemptNumber: 1 }, { unique: true });
examAttemptSchema.index({ examId: 1, status: 1, lastActivityAt: -1 });
examAttemptSchema.index({ studentId: 1, createdAt: -1 });

export const ExamAttempt =
  mongoose.models.ExamAttempt || mongoose.model('ExamAttempt', examAttemptSchema);
