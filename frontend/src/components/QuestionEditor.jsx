import React, { useEffect, useState } from 'react';
import { Eye, Save, X } from 'lucide-react';
import { validateQuestionForm } from '../utils/validation';

const EMPTY_FORM = {
  examId: '',
  subject: '',
  topic: '',
  difficulty: 'Medium',
  questionText: '',
  options: { A: '', B: '', C: '', D: '' },
  correctOption: 'A',
  marks: 2,
  negativeMarks: 0,
};

export default function QuestionEditor({
  isOpen,
  initialQuestion = null,
  exams = [],
  defaultExamId = '',
  defaultSubject = '',
  onSave,
  onClose,
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialQuestion) {
      setForm({
        ...initialQuestion,
        options: { ...initialQuestion.options },
      });
    } else {
      const selectedExam = defaultExamId ? exams.find((e) => e.id === defaultExamId) : null;
      setForm({
        ...EMPTY_FORM,
        examId: selectedExam?.id || '',
        subject: selectedExam?.subject || defaultSubject || '',
        negativeMarks: selectedExam?.negativeMarkingEnabled ? selectedExam.negativeMarkValue : 0,
      });
    }
    setErrors({});
    setShowPreview(false);
  }, [isOpen, initialQuestion, exams, defaultExamId, defaultSubject]);

  if (!isOpen) return null;

  const handleExamChange = (examId) => {
    const matched = exams.find((e) => e.id === examId);
    setForm((prev) => ({
      ...prev,
      examId,
      subject: matched?.subject || prev.subject,
      negativeMarks: matched?.negativeMarkingEnabled ? matched.negativeMarkValue : 0,
    }));
  };

  const handleOptionChange = (key, value) => {
    setForm((prev) => ({
      ...prev,
      options: { ...prev.options, [key]: value },
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const check = validateQuestionForm(form);
    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }
    onSave({
      ...form,
      marks: Number(form.marks),
      negativeMarks: Number(form.negativeMarks || 0),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-2.5 sm:p-4">
      <div className="bg-white border border-tce-border rounded-lg shadow-elevated max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-tce-surface border-b border-tce-border flex items-center justify-between">
          <h3 className="text-sm font-heading font-bold text-tce-charcoal">
            {initialQuestion ? 'Edit MCQ Question' : 'Add New MCQ Question'}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border border-tce-border bg-white hover:bg-tce-blue-tint text-tce-blue"
            >
              <Eye className="w-3.5 h-3.5" />
              {showPreview ? 'Edit Form' : 'Preview'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-tce-muted hover:text-tce-charcoal"
              aria-label="Close question editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {showPreview ? (
            <div className="border border-tce-border rounded-md p-4 bg-tce-surface/60 space-y-3">
              <div className="flex items-center justify-between text-xs text-tce-muted">
                <span>
                  {form.subject || 'Subject'} • {form.topic || 'Topic'} • {form.difficulty}
                </span>
                <span>
                  +{form.marks} / -{form.negativeMarks} Marks
                </span>
              </div>
              <p className="text-sm font-semibold text-tce-charcoal">
                {form.questionText || 'Question text preview...'}
              </p>
              <div className="space-y-2">
                {['A', 'B', 'C', 'D'].map((key) => (
                  <div
                    key={key}
                    className={`px-3 py-2 rounded border text-xs flex items-center justify-between ${
                      form.correctOption === key
                        ? 'bg-emerald-50 border-tce-green text-tce-green font-semibold'
                        : 'bg-white border-tce-border text-tce-charcoal'
                    }`}
                  >
                    <span>
                      <strong>{key}.</strong> {form.options[key] || `Option ${key}`}
                    </span>
                    {form.correctOption === key && <span>Correct Answer (Admin Only)</span>}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Assigned Examination (Optional)
                  </label>
                  <select
                    value={form.examId}
                    onChange={(e) => handleExamChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue bg-white"
                  >
                    <option value="">Unassigned / Current Exam</option>
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.code} — {ex.title}
                      </option>
                    ))}
                  </select>
                  {errors.examId && (
                    <p className="text-[11px] text-tce-maroon mt-0.5">{errors.examId}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Subject *
                  </label>
                  <input
                    type="text"
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                    placeholder="e.g., Operating Systems"
                  />
                  {errors.subject && (
                    <p className="text-[11px] text-tce-maroon mt-0.5">{errors.subject}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Topic (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.topic}
                    onChange={(e) => setForm({ ...form, topic: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                    placeholder="e.g., Deadlocks"
                  />
                  {errors.topic && (
                    <p className="text-[11px] text-tce-maroon mt-0.5">{errors.topic}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-tce-charcoal mb-1">
                  Question Text *
                </label>
                <textarea
                  rows={3}
                  value={form.questionText}
                  onChange={(e) => setForm({ ...form, questionText: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                  placeholder="Enter clear multiple-choice question prompt..."
                />
                {errors.questionText && (
                  <p className="text-[11px] text-tce-maroon mt-0.5">{errors.questionText}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {['A', 'B', 'C', 'D'].map((key) => (
                  <div key={key}>
                    <label className="block text-xs font-medium text-tce-charcoal mb-1">
                      Option {key} *
                    </label>
                    <input
                      type="text"
                      value={form.options[key]}
                      onChange={(e) => handleOptionChange(key, e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                      placeholder={`Enter option ${key}`}
                    />
                    {errors[`option${key}`] && (
                      <p className="text-[11px] text-tce-maroon mt-0.5">
                        {errors[`option${key}`]}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Correct Answer *
                  </label>
                  <select
                    value={form.correctOption}
                    onChange={(e) => setForm({ ...form, correctOption: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-tce-border rounded bg-white focus:outline-none focus:border-tce-blue"
                  >
                    <option value="A">Option A</option>
                    <option value="B">Option B</option>
                    <option value="C">Option C</option>
                    <option value="D">Option D</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Difficulty
                  </label>
                  <select
                    value={form.difficulty}
                    onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-tce-border rounded bg-white focus:outline-none focus:border-tce-blue"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Marks *
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={form.marks}
                    onChange={(e) => setForm({ ...form, marks: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-tce-charcoal mb-1">
                    Negative Marks
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.25"
                    value={form.negativeMarks}
                    onChange={(e) => setForm({ ...form, negativeMarks: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                  />
                </div>
              </div>
            </>
          )}

          <div className="pt-3 border-t border-tce-border flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium border border-tce-border rounded text-tce-charcoal hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white rounded"
            >
              <Save className="w-3.5 h-3.5" />
              {initialQuestion ? 'Update Question' : 'Save Question'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
