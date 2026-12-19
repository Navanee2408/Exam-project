import mongoose from 'mongoose';

const examSchema = new mongoose.Schema(
  {
    externalId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },
    code: {
      type: String,
      trim: true,
      default: '',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    examDate: {
      type: String,
      trim: true,
      default: '',
    },
    startTime: {
      type: String,
      trim: true,
      default: '',
    },
    endTime: {
      type: String,
      trim: true,
      default: '',
    },
    durationMinutes: {
      type: Number,
      default: 45,
      min: 1,
    },
    totalMarks: {
      type: Number,
      default: 0,
      min: 0,
    },
    passPercentage: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
    },
    passFailEnabled: {
      type: Boolean,
      default: false,
    },
    passingMarks: {
      type: Number,
      default: null,
      min: 0,
    },
    resultsPublished: {
      type: Boolean,
      default: false,
    },
    resultsPublishedAt: {
      type: Date,
      default: null,
    },
    maxTabSwitches: {
      type: Number,
      default: 5,
      min: 1,
    },
    negativeMarkingEnabled: {
      type: Boolean,
      default: false,
    },
    negativeMarkValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    questionIds: {
      type: [String],
      default: [],
    },
    totalQuestions: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['Draft', 'Published', 'Live', 'Completed', 'Cancelled'],
      default: 'Draft',
      index: true,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

examSchema.index({ status: 1, createdAt: -1 });

examSchema.methods.toSummary = function toSummary() {
  const mongoId = String(this._id);
  const externalId = this.externalId || mongoId;
  return {
    id: externalId,
    mongoId,
    externalId,
    code: this.code || '',
    title: this.title,
    subject: this.subject,
    description: this.description || '',
    examDate: this.examDate || '',
    startTime: this.startTime || '',
    endTime: this.endTime || '',
    durationMinutes: Number(this.durationMinutes || 0),
    totalMarks: Number(this.totalMarks || 0),
    passPercentage: Number(this.passPercentage || 50),
    passFailEnabled: Boolean(this.passFailEnabled),
    passingMarks:
      this.passFailEnabled && this.passingMarks !== null && this.passingMarks !== undefined
        ? Number(this.passingMarks)
        : null,
    resultsPublished: Boolean(this.resultsPublished),
    resultsPublishedAt: this.resultsPublishedAt ? this.resultsPublishedAt.toISOString() : null,
    maxTabSwitches: Number(this.maxTabSwitches || 5),
    negativeMarkingEnabled: Boolean(this.negativeMarkingEnabled),
    negativeMarkValue: Number(this.negativeMarkValue || 0),
    questionIds: Array.isArray(this.questionIds) ? this.questionIds : [],
    totalQuestions: Number(this.totalQuestions || 0),
    status: this.status,
    startedAt: this.startedAt ? this.startedAt.toISOString() : null,
    endedAt: this.endedAt ? this.endedAt.toISOString() : null,
    createdAt: this.createdAt ? this.createdAt.toISOString() : null,
  };
};

export const Exam = mongoose.models.Exam || mongoose.model('Exam', examSchema);
