import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ['STUDENT', 'ADMIN'],
      default: 'STUDENT',
    },
    registerNumber: {
      type: String,
      trim: true,
      default: '',
    },
    googleSub: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },
    avatarUrl: {
      type: String,
      trim: true,
      default: '',
    },
    avatarInitials: {
      type: String,
      trim: true,
      default: '',
    },
    authProvider: {
      type: String,
      enum: ['GOOGLE', 'LOCAL'],
      default: 'GOOGLE',
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    active: {
      type: Boolean,
      default: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Enforce at most ONE ADMIN document across the entire database
userSchema.index(
  { role: 1 },
  {
    unique: true,
    partialFilterExpression: { role: 'ADMIN' },
  }
);
userSchema.index({ email: 1, role: 1 });
userSchema.index({ role: 1, createdAt: -1 });
userSchema.index({ role: 1, active: 1 });
userSchema.index(
  { registerNumber: 1 },
  {
    unique: true,
    partialFilterExpression: {
      role: 'STUDENT',
      registerNumber: { $type: 'string', $gt: '' },
    },
  }
);

userSchema.methods.toPublicProfile = function toPublicProfile() {
  const cleanRegNo = (this.registerNumber || '').trim();
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    role: this.role,
    registerNumber: cleanRegNo,
    profileCompleted: Boolean(cleanRegNo),
    avatarUrl: this.avatarUrl || '',
    avatarInitials: this.avatarInitials || '',
    authProvider: this.authProvider || 'GOOGLE',
    active: Boolean(this.active),
    emailVerified: Boolean(this.emailVerified),
    lastLoginAt: this.lastLoginAt ? this.lastLoginAt.toISOString() : null,
    createdAt: this.createdAt ? this.createdAt.toISOString() : null,
  };
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
