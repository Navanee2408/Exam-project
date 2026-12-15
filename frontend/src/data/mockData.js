// Clean initial state for TCE Online Examination System launch
// All sample students, exams, questions, attempts, and results have been cleared.

export const INITIAL_STUDENTS = [];

export const INITIAL_QUESTIONS = [];

export const INITIAL_EXAMS = [];

export const INITIAL_ATTEMPTS = [];

export const INITIAL_RESULTS = [];

export const INITIAL_SETTINGS = {
  deduplicationWindowMs: 800,
  defaultMaxTabSwitches: 5,
  terminatedResultPolicy: 'RECORD_LAST_SAVED_MARKED_TERMINATED',
  notifyAdminOnTabSwitch: true,
  notifyAdminOnExamSubmission: true,
};
