import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit2,
  Eye,
  FilePlus2,
  Library,
  Play,
  Plus,
  Save,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import QuestionEditor from '../../components/QuestionEditor';
import ConfirmationModal from '../../components/ConfirmationModal';
import { useExamPortal } from '../../context/ExamPortalContext';
import { useToast } from '../../context/ToastContext';
import { getAdminConfiguredPasswordPreview } from '../../services/examService';
import { validateExamForm, validateExamReadyToPublish } from '../../utils/validation';

const DEFAULT_FORM = {
  code: '',
  title: '',
  subject: '',
  description: '',
  examDate: '2026-12-05',
  startTime: '10:00',
  endTime: '11:30',
  durationMinutes: 45,
  totalMarks: 10,
  passPercentage: 50,
  passFailEnabled: false,
  passingMarks: '',
  resultsPublished: false,
  negativeMarkingEnabled: false,
  negativeMarkValue: 0.5,
  maxTabSwitches: 5,
  examPassword: '',
};

export default function CreateExam() {
  const [searchParams] = useSearchParams();
  const editExamId = searchParams.get('edit');
  const navigate = useNavigate();

  const {
    exams,
    questions,
    createOrUpdateExam,
    startExam,
    endExam,
    addQuestion,
    updateQuestion,
  } = useExamPortal();
  const { addToast } = useToast();

  const existingExam = useMemo(
    () => (editExamId ? exams.find((e) => e.id === editExamId) : null),
    [exams, editExamId]
  );

  const [form, setForm] = useState(DEFAULT_FORM);
  const [attachedQuestionIds, setAttachedQuestionIds] = useState([]);
  const [errors, setErrors] = useState({});

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [previewQuestion, setPreviewQuestion] = useState(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const [confirmLifecycle, setConfirmLifecycle] = useState(null); // 'start' | 'end'

  useEffect(() => {
    if (existingExam) {
      setForm({
        code: existingExam.code || '',
        title: existingExam.title || '',
        subject: existingExam.subject || '',
        description: existingExam.description || '',
        examDate: existingExam.examDate || '2026-12-05',
        startTime: existingExam.startTime || '10:00',
        endTime: existingExam.endTime || '11:30',
        durationMinutes: existingExam.durationMinutes || 45,
        totalMarks: existingExam.totalMarks || 10,
        passPercentage: existingExam.passPercentage || 50,
        passFailEnabled: Boolean(existingExam.passFailEnabled),
        passingMarks:
          existingExam.passFailEnabled &&
          existingExam.passingMarks !== null &&
          existingExam.passingMarks !== undefined
            ? String(existingExam.passingMarks)
            : '',
        resultsPublished: Boolean(existingExam.resultsPublished),
        negativeMarkingEnabled: Boolean(existingExam.negativeMarkingEnabled),
        negativeMarkValue: existingExam.negativeMarkValue || 0,
        maxTabSwitches: existingExam.maxTabSwitches || 5,
        examPassword: getAdminConfiguredPasswordPreview(existingExam.id),
      });
      const fallbackIds = questions
        .filter((q) => q.examId === existingExam.id)
        .map((q) => q.id);
      setAttachedQuestionIds(
        existingExam.questionIds?.length ? existingExam.questionIds : fallbackIds
      );
    }
  }, [existingExam, questions]);

  const attachedQuestions = useMemo(() => {
    const map = new Map(questions.map((q) => [q.id, q]));
    return attachedQuestionIds.map((id) => map.get(id)).filter(Boolean);
  }, [attachedQuestionIds, questions]);

  const attachedTotalMarks = useMemo(
    () => attachedQuestions.reduce((sum, q) => sum + Number(q.marks || 0), 0),
    [attachedQuestions]
  );

  const marksMatch = Math.abs(attachedTotalMarks - Number(form.totalMarks || 0)) < 0.001;

  const moveQuestion = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= attachedQuestionIds.length) return;
    setAttachedQuestionIds((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleSaveInlineQuestion = (qPayload) => {
    if (editingQuestion) {
      updateQuestion(editingQuestion.id, qPayload);
      addToast({ title: 'Question Updated', message: 'MCQ updated.', type: 'success' });
    } else {
      const createdQ = addQuestion({
        ...qPayload,
        examId: existingExam?.id || '',
      });
      setAttachedQuestionIds((prev) => [...prev, createdQ.id]);
      addToast({ title: 'Question Added', message: 'New MCQ attached to exam.', type: 'success' });
    }
    setEditorOpen(false);
    setEditingQuestion(null);
  };

  const handlePersistExam = (targetStatus) => {
    const check = validateExamForm(form, Boolean(existingExam));
    if (!check.isValid) {
      setErrors(check.errors);
      addToast({
        title: 'Validation Failed',
        message: 'Please correct the highlighted examination fields.',
        type: 'warning',
      });
      return;
    }

    if (targetStatus === 'Published') {
      const readyCheck = validateExamReadyToPublish(form.totalMarks, attachedQuestions);
      if (!readyCheck.ready) {
        addToast({
          title: 'Cannot Publish Examination',
          message: readyCheck.message,
          type: 'error',
        });
        return;
      }
    }

    const payload = {
      code: form.code.trim(),
      title: form.title.trim(),
      subject: form.subject.trim(),
      description: form.description.trim(),
      examDate: form.examDate,
      startTime: form.startTime,
      endTime: form.endTime,
      durationMinutes: Number(form.durationMinutes),
      totalMarks: Number(form.totalMarks),
      passPercentage: Number(form.passPercentage || 50),
      passFailEnabled: Boolean(form.passFailEnabled),
      passingMarks: form.passFailEnabled ? Number(form.passingMarks) : null,
      resultsPublished: Boolean(form.resultsPublished),
      negativeMarkingEnabled: Boolean(form.negativeMarkingEnabled),
      negativeMarkValue: form.negativeMarkingEnabled ? Number(form.negativeMarkValue || 0) : 0,
      maxTabSwitches: Number(form.maxTabSwitches || 5),
    };

    const saved = createOrUpdateExam({
      examId: existingExam?.id || null,
      examPayload: payload,
      examPassword: form.examPassword,
      questionIds: attachedQuestionIds,
      status: targetStatus,
    });

    if (saved?.id) {
      attachedQuestionIds.forEach((qid) => {
        const q = questions.find((item) => item.id === qid);
        if (q && !q.examId) {
          updateQuestion(qid, { examId: saved.id });
        }
      });
    }

    addToast({
      title: targetStatus === 'Published' ? 'Examination Published' : 'Saved as Draft',
      message: `${payload.title} saved (${targetStatus}). All authenticated @student.tce.edu.in students can see published exams.`,
      type: 'success',
    });
    navigate('/admin/exams');
  };

  const handleConfirmLifecycle = () => {
    if (!existingExam || !confirmLifecycle) return;
    if (confirmLifecycle === 'start') {
      const readyCheck = validateExamReadyToPublish(form.totalMarks, attachedQuestions);
      if (!readyCheck.ready) {
        addToast({ title: 'Cannot Start Exam', message: readyCheck.message, type: 'error' });
        setConfirmLifecycle(null);
        return;
      }
      startExam(existingExam.id);
      addToast({
        title: 'Examination Started (LIVE)',
        message: `${existingExam.title} is now LIVE for all authenticated students.`,
        type: 'success',
      });
    } else if (confirmLifecycle === 'end') {
      endExam(existingExam.id);
      addToast({
        title: 'Examination Ended',
        message: `${existingExam.title} has been closed.`,
        type: 'info',
      });
    }
    setConfirmLifecycle(null);
    navigate('/admin/exams');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Exam Details Form — No Department / Year / Semester / Section Restrictions */}
      <div className="bg-white border border-tce-border rounded-md shadow-card overflow-hidden">
        <div className="px-5 py-3 bg-tce-surface border-b border-tce-border flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FilePlus2 className="w-4 h-4 text-tce-maroon" />
            <h2 className="text-sm font-heading font-bold text-tce-charcoal">
              {existingExam ? `Edit Examination` : 'Create Examination'}
            </h2>
          </div>
          <span className="text-[11px] text-tce-muted">
            Visible to all @student.tce.edu.in students • Password-protected entry
          </span>
        </div>

        <div className="p-3.5 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Course Code (Optional)
              </label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-tce-border rounded font-mono focus:outline-none focus:border-tce-blue"
                placeholder="e.g., 22CS610"
              />
            </div>

            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Examination Name *
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                placeholder="e.g., Operating Systems - Assessment II"
              />
              {errors.title && <p className="text-[11px] text-tce-maroon mt-0.5">{errors.title}</p>}
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Subject Name *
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

            <div className="md:col-span-12">
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Examination Description
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                placeholder="Syllabus coverage and candidate instructions..."
              />
            </div>
          </div>

          {/* Timing, Security Password & Marking */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5 pt-3 border-t border-tce-border">
            <div>
              <label className="block text-xs font-medium text-tce-charcoal mb-1">Exam Date *</label>
              <input
                type="date"
                value={form.examDate}
                onChange={(e) => setForm({ ...form, examDate: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-tce-border rounded"
              />
              {errors.examDate && (
                <p className="text-[11px] text-tce-maroon mt-0.5">{errors.examDate}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-tce-charcoal mb-1">Start Time *</label>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-tce-border rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-tce-charcoal mb-1">End Time *</label>
              <input
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-tce-border rounded"
              />
              {errors.endTime && (
                <p className="text-[11px] text-tce-maroon mt-0.5">{errors.endTime}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Duration in Minutes *
              </label>
              <input
                type="number"
                min="5"
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-tce-border rounded"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-tce-charcoal mb-1">Total Marks *</label>
              <input
                type="number"
                min="1"
                value={form.totalMarks}
                onChange={(e) => setForm({ ...form, totalMarks: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-tce-border rounded"
              />
              {errors.totalMarks && (
                <p className="text-[11px] text-tce-maroon mt-0.5">{errors.totalMarks}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Maximum Tab Switches *
              </label>
              <input
                type="number"
                min="1"
                max="10"
                value={form.maxTabSwitches}
                onChange={(e) => setForm({ ...form, maxTabSwitches: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-tce-border rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Negative Marking (Optional)
              </label>
              <div className="flex items-center gap-2 h-8">
                <input
                  id="neg-check"
                  type="checkbox"
                  checked={form.negativeMarkingEnabled}
                  onChange={(e) =>
                    setForm({ ...form, negativeMarkingEnabled: e.target.checked })
                  }
                />
                <label htmlFor="neg-check" className="text-xs">
                  Enable
                </label>
                {form.negativeMarkingEnabled && (
                  <input
                    type="number"
                    min="0"
                    step="0.25"
                    value={form.negativeMarkValue}
                    onChange={(e) => setForm({ ...form, negativeMarkValue: e.target.value })}
                    className="w-16 px-2 py-1 text-xs border border-tce-border rounded"
                  />
                )}
              </div>
            </div>

            <div className="col-span-1 sm:col-span-2 md:col-span-2 border border-tce-border rounded p-2.5 bg-tce-surface/50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="passfail-toggle" className="text-xs font-medium text-tce-charcoal cursor-pointer">
                  Enable Pass / Fail Evaluation
                </label>
                <input
                  id="passfail-toggle"
                  type="checkbox"
                  checked={Boolean(form.passFailEnabled)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      passFailEnabled: e.target.checked,
                      passingMarks: e.target.checked ? form.passingMarks : '',
                    })
                  }
                  className="h-4 w-4 accent-tce-maroon cursor-pointer"
                />
              </div>
              {form.passFailEnabled ? (
                <div>
                  <label
                    htmlFor="passing-marks-input"
                    className="block text-[11px] font-medium text-tce-charcoal mb-1"
                  >
                    Passing Marks * (0 to {form.totalMarks || 0})
                  </label>
                  <input
                    id="passing-marks-input"
                    type="number"
                    min="0"
                    max={form.totalMarks || undefined}
                    step="0.5"
                    value={form.passingMarks}
                    onChange={(e) => setForm({ ...form, passingMarks: e.target.value })}
                    placeholder="e.g., 40"
                    className="w-full px-3 py-1.5 text-xs border border-tce-border rounded bg-white"
                  />
                  {errors.passingMarks && (
                    <p className="text-[11px] text-tce-maroon mt-0.5">{errors.passingMarks}</p>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-tce-muted">
                  Disabled — Student results will show obtained marks and percentage only.
                </p>
              )}
            </div>

            <div className="col-span-1 sm:col-span-2 md:col-span-2 border border-tce-border rounded p-2.5 bg-tce-surface/50 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="publish-results-toggle" className="text-xs font-medium text-tce-charcoal cursor-pointer">
                  Publish Results to Students
                </label>
                <input
                  id="publish-results-toggle"
                  type="checkbox"
                  checked={Boolean(form.resultsPublished)}
                  onChange={(e) =>
                    setForm({ ...form, resultsPublished: e.target.checked })
                  }
                  className="h-4 w-4 accent-tce-blue cursor-pointer"
                />
              </div>
              <p className="text-[11px] text-tce-muted">
                {form.resultsPublished
                  ? 'Published — Students can view their marks after submitting.'
                  : 'Hidden (Default) — Students see submission confirmation until admin publishes results.'}
              </p>
            </div>

            <div className="col-span-1 sm:col-span-2">
              <label className="block text-xs font-medium text-tce-charcoal mb-1">
                Exam Password * (Required for student entry)
              </label>
              <input
                type="text"
                value={form.examPassword}
                onChange={(e) => setForm({ ...form, examPassword: e.target.value })}
                className="w-full px-3 py-1.5 text-xs font-mono border border-tce-border rounded focus:outline-none focus:border-tce-blue"
                placeholder="Enter exam entry password (e.g. TCE@EXAM26)"
              />
              {errors.examPassword && (
                <p className="text-[11px] text-tce-maroon mt-0.5">{errors.examPassword}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Question Management Section */}
      <div className="bg-white border border-tce-border rounded-md shadow-card overflow-hidden">
        <div className="px-5 py-3 bg-tce-surface border-b border-tce-border flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-heading font-bold text-tce-charcoal uppercase">
              Examination Questions ({attachedQuestions.length} Questions)
            </h3>
            <p className="text-[11px] text-tce-muted">
              Total Question Marks:{' '}
              <strong className={marksMatch ? 'text-tce-green' : 'text-tce-maroon'}>
                {attachedTotalMarks} / {form.totalMarks || 0} Marks
              </strong>{' '}
              {marksMatch ? '(Matches Total Marks)' : '(Must match Total Marks before publishing)'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setBankPickerOpen(true)}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-tce-blue text-tce-blue bg-white hover:bg-tce-blue-tint"
            >
              <Library className="w-3.5 h-3.5" />
              Attach from Bank
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingQuestion(null);
                setEditorOpen(true);
              }}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-tce-blue hover:bg-tce-blue-dark text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              Create New Question
            </button>
          </div>
        </div>

        <div className="p-4 space-y-2.5">
          {!marksMatch && (
            <div className="p-2.5 rounded bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-800">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                Attached question marks ({attachedTotalMarks}) do not match Total Marks (
                {form.totalMarks}). You can save as Draft now, or match Total Marks to publish.
              </span>
            </div>
          )}

          {attachedQuestions.length === 0 ? (
            <div className="py-8 text-center text-xs text-tce-muted border border-dashed border-tce-border rounded">
              No questions attached yet. Create new MCQ questions or attach from the Question Bank.
            </div>
          ) : (
            <div className="divide-y divide-tce-border border border-tce-border rounded">
              {attachedQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3 hover:bg-tce-surface/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px] text-tce-muted">
                      <span className="font-mono font-bold text-tce-blue">Q{idx + 1}</span>
                      <span>
                        +{q.marks} / -{q.negativeMarks || 0} marks • Correct: Option {q.correctOption}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-tce-charcoal mt-0.5">{q.questionText}</p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveQuestion(idx, -1)}
                      className="p-1 rounded border border-tce-border hover:bg-white disabled:opacity-30"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === attachedQuestions.length - 1}
                      onClick={() => moveQuestion(idx, 1)}
                      className="p-1 rounded border border-tce-border hover:bg-white disabled:opacity-30"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewQuestion(q)}
                      className="p-1 rounded border border-tce-border hover:bg-tce-blue-tint text-tce-blue"
                      title="Preview"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuestion(q);
                        setEditorOpen(true);
                      }}
                      className="p-1 rounded border border-tce-border hover:bg-tce-blue-tint text-tce-blue"
                      title="Edit"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(q.id)}
                      className="p-1 rounded border border-tce-border hover:bg-tce-maroon-tint text-tce-maroon"
                      title="Delete / Remove from Exam"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Exam Controls: SAVE AS DRAFT / PUBLISH EXAM / START EXAM / END EXAM */}
        <div className="px-4 sm:px-5 py-3.5 bg-tce-surface border-t border-tce-border flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {existingExam?.status === 'Published' && (
              <button
                type="button"
                onClick={() => setConfirmLifecycle('start')}
                className="w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-tce-green hover:bg-emerald-800 text-white"
              >
                <Play className="w-3.5 h-3.5" />
                START EXAM
              </button>
            )}
            {existingExam?.status === 'Live' && (
              <button
                type="button"
                onClick={() => setConfirmLifecycle('end')}
                className="w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
              >
                <Square className="w-3.5 h-3.5" />
                END EXAM
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={() => handlePersistExam('Draft')}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded text-xs font-semibold border border-tce-border bg-white hover:bg-gray-50 text-tce-charcoal"
            >
              <Save className="w-3.5 h-3.5 text-tce-blue" />
              SAVE AS DRAFT
            </button>
            <button
              type="button"
              onClick={() => handlePersistExam('Published')}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              PUBLISH EXAM
            </button>
          </div>
        </div>
      </div>

      {/* Inline Question Editor */}
      <QuestionEditor
        isOpen={editorOpen}
        initialQuestion={editingQuestion}
        exams={exams}
        defaultExamId={existingExam?.id || ''}
        defaultSubject={form.subject}
        onSave={handleSaveInlineQuestion}
        onClose={() => {
          setEditorOpen(false);
          setEditingQuestion(null);
        }}
      />

      {/* Question Bank Picker Modal */}
      {bankPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white border border-tce-border rounded-lg shadow-elevated max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 bg-tce-surface border-b border-tce-border flex items-center justify-between">
              <h3 className="text-sm font-heading font-bold text-tce-charcoal">
                Attach Questions from Question Bank
              </h3>
              <button
                type="button"
                onClick={() => setBankPickerOpen(false)}
                className="text-tce-muted hover:text-tce-charcoal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 divide-y divide-tce-border text-xs">
              {questions.map((q) => {
                const isAttached = attachedQuestionIds.includes(q.id);
                return (
                  <label
                    key={q.id}
                    className="py-2.5 flex items-start gap-3 cursor-pointer hover:bg-tce-surface/50 px-2 rounded"
                  >
                    <input
                      type="checkbox"
                      checked={isAttached}
                      onChange={() => {
                        setAttachedQuestionIds((prev) =>
                          isAttached ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                        );
                      }}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <p className="font-semibold text-tce-charcoal">{q.questionText}</p>
                      <p className="text-[11px] text-tce-muted">
                        {q.subject} • +{q.marks} marks • Correct: {q.correctOption}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="px-5 py-3 bg-tce-surface border-t border-tce-border flex justify-end">
              <button
                type="button"
                onClick={() => setBankPickerOpen(false)}
                className="px-4 py-1.5 rounded text-xs font-semibold bg-tce-blue text-white"
              >
                Done ({attachedQuestionIds.length} Attached)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Question Modal */}
      {previewQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white border border-tce-border rounded-lg shadow-elevated max-w-lg w-full p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-tce-border pb-2">
              <h4 className="text-xs font-heading font-bold text-tce-blue uppercase">
                Question Preview
              </h4>
              <button
                type="button"
                onClick={() => setPreviewQuestion(null)}
                className="text-tce-muted hover:text-tce-charcoal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm font-semibold text-tce-charcoal">{previewQuestion.questionText}</p>
            <div className="space-y-1.5 text-xs">
              {['A', 'B', 'C', 'D'].map((k) => (
                <div
                  key={k}
                  className={`px-3 py-2 rounded border ${
                    previewQuestion.correctOption === k
                      ? 'bg-emerald-50 border-tce-green text-tce-green font-semibold'
                      : 'bg-tce-surface border-tce-border'
                  }`}
                >
                  <strong>{k}.</strong> {previewQuestion.options[k]}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={Boolean(confirmRemoveId)}
        title="Remove Question from Examination"
        message="Remove this question from this examination?"
        confirmLabel="Remove"
        onCancel={() => setConfirmRemoveId(null)}
        onConfirm={() => {
          setAttachedQuestionIds((prev) => prev.filter((id) => id !== confirmRemoveId));
          setConfirmRemoveId(null);
        }}
      />

      <ConfirmationModal
        isOpen={Boolean(confirmLifecycle)}
        title={confirmLifecycle === 'start' ? 'Start Examination Now?' : 'End Examination Now?'}
        message={
          confirmLifecycle === 'start'
            ? `Starting "${existingExam?.title}" will make it LIVE immediately for all authenticated students.`
            : `Ending "${existingExam?.title}" will close entry and mark it Completed.`
        }
        confirmLabel={confirmLifecycle === 'start' ? 'Start Exam' : 'End Exam'}
        variant={confirmLifecycle === 'start' ? 'blue' : 'maroon'}
        onCancel={() => setConfirmLifecycle(null)}
        onConfirm={handleConfirmLifecycle}
      />
    </div>
  );
}
