export const ALLOWED_STUDENT_DOMAIN =
  import.meta.env?.VITE_ALLOWED_STUDENT_DOMAIN || 'student.tce.edu.in';

export function validateStudentGoogleEmail(email) {
  if (!email || typeof email !== 'string') {
    return { valid: false, message: 'Please enter your TCE student Google email address.' };
  }
  const trimmed = email.trim().toLowerCase();
  const emailPattern = /^[a-z0-9._%+-]+@student\.tce\.edu\.in$/;
  if (!trimmed.includes('@')) {
    return { valid: false, message: 'Enter a valid email address.' };
  }
  if (!trimmed.endsWith(`@${ALLOWED_STUDENT_DOMAIN}`)) {
    return {
      valid: false,
      message: `Access restricted: Only verified Google accounts ending with @${ALLOWED_STUDENT_DOMAIN} are permitted.`,
    };
  }
  if (!emailPattern.test(trimmed)) {
    return { valid: false, message: 'Email format is invalid.' };
  }
  return { valid: true, email: trimmed };
}

export function validateAdminCredentials(email, password) {
  if (!email || !email.trim()) {
    return { valid: false, message: 'Administrator email is required.' };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    return { valid: false, message: 'Enter a valid institutional email address.' };
  }
  if (!password || password.length < 6) {
    return { valid: false, message: 'Password must be at least 6 characters.' };
  }
  return { valid: true };
}

export function validateExamForm(form, isEditing = false) {
  const errors = {};
  if (!form.title?.trim()) errors.title = 'Examination name is required.';
  if (!form.subject?.trim()) errors.subject = 'Subject name is required.';
  if (!form.examDate) errors.examDate = 'Examination date is required.';
  if (!form.startTime) errors.startTime = 'Start time is required.';
  if (!form.endTime) errors.endTime = 'End time is required.';
  if (form.startTime && form.endTime && form.endTime <= form.startTime) {
    errors.endTime = 'End time must be after start time.';
  }
  if (!form.durationMinutes || Number(form.durationMinutes) < 5) {
    errors.durationMinutes = 'Duration must be at least 5 minutes.';
  }
  if (!form.totalMarks || Number(form.totalMarks) <= 0) {
    errors.totalMarks = 'Total marks must be greater than 0.';
  }
  if (form.passFailEnabled) {
    const rawPassing = form.passingMarks;
    const numPassing = Number(rawPassing);
    if (rawPassing === '' || rawPassing === null || rawPassing === undefined || Number.isNaN(numPassing)) {
      errors.passingMarks = 'Passing marks are required when Pass / Fail evaluation is enabled.';
    } else if (numPassing < 0) {
      errors.passingMarks = 'Passing marks must be greater than or equal to 0.';
    } else if (numPassing > Number(form.totalMarks || 0)) {
      errors.passingMarks = 'Passing marks cannot exceed total marks.';
    }
  }
  if (form.negativeMarkingEnabled && Number(form.negativeMarkValue) < 0) {
    errors.negativeMarkValue = 'Negative mark value cannot be negative.';
  }
  if (!form.maxTabSwitches || Number(form.maxTabSwitches) < 1) {
    errors.maxTabSwitches = 'Maximum tab switches must be at least 1.';
  }
  if (!isEditing && (!form.examPassword || form.examPassword.trim().length < 4)) {
    errors.examPassword = 'Examination password must be at least 4 characters.';
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateExamReadyToPublish(totalMarks, attachedQuestions) {
  if (!attachedQuestions || attachedQuestions.length === 0) {
    return {
      ready: false,
      message: 'Add or attach at least one MCQ question before publishing or starting the examination.',
    };
  }
  const sumMarks = attachedQuestions.reduce((acc, q) => acc + Number(q.marks || 0), 0);
  if (Math.abs(sumMarks - Number(totalMarks)) > 0.001) {
    return {
      ready: false,
      message: `Attached question marks (${sumMarks}) must exactly match Examination Total Marks (${totalMarks}) before publishing.`,
    };
  }
  return { ready: true, sumMarks };
}

export function validateQuestionForm(form) {
  const errors = {};
  if (!form.questionText?.trim()) errors.questionText = 'Question text is required.';
  if (!form.options?.A?.trim()) errors.optionA = 'Option A is required.';
  if (!form.options?.B?.trim()) errors.optionB = 'Option B is required.';
  if (!form.options?.C?.trim()) errors.optionC = 'Option C is required.';
  if (!form.options?.D?.trim()) errors.optionD = 'Option D is required.';
  if (!['A', 'B', 'C', 'D'].includes(form.correctOption)) {
    errors.correctOption = 'Select the correct option (A-D).';
  }
  if (!form.marks || Number(form.marks) <= 0) errors.marks = 'Marks must be greater than 0.';
  if (Number(form.negativeMarks) < 0) errors.negativeMarks = 'Negative marks cannot be negative.';
  if (!form.subject?.trim()) errors.subject = 'Subject is required.';
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
