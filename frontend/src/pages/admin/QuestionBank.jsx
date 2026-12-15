import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit2, Eye, EyeOff, Plus, Search, Trash2 } from 'lucide-react';
import QuestionEditor from '../../components/QuestionEditor';
import ConfirmationModal from '../../components/ConfirmationModal';
import { useExamPortal } from '../../context/ExamPortalContext';
import { useToast } from '../../context/ToastContext';

export default function QuestionBank() {
  const [searchParams] = useSearchParams();
  const initialExamId = searchParams.get('examId') || 'ALL';

  const { exams, questions, addQuestion, updateQuestion, deleteQuestion } = useExamPortal();
  const { addToast } = useToast();

  const [selectedExamId, setSelectedExamId] = useState(initialExamId);
  const [difficultyFilter, setDifficultyFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showAnswerKeys, setShowAnswerKeys] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      const matchExam = selectedExamId === 'ALL' || q.examId === selectedExamId;
      const matchDiff = difficultyFilter === 'ALL' || q.difficulty === difficultyFilter;
      const term = search.trim().toLowerCase();
      const matchSearch =
        !term ||
        q.questionText.toLowerCase().includes(term) ||
        q.subject.toLowerCase().includes(term) ||
        q.topic.toLowerCase().includes(term);
      return matchExam && matchDiff && matchSearch;
    });
  }, [questions, selectedExamId, difficultyFilter, search]);

  const totalMarks = useMemo(
    () => filteredQuestions.reduce((acc, q) => acc + Number(q.marks || 0), 0),
    [filteredQuestions]
  );

  const handleSaveQuestion = (payload) => {
    if (editingQuestion) {
      updateQuestion(editingQuestion.id, payload);
      addToast({
        title: 'Question Updated',
        message: 'MCQ item updated in the question bank.',
        type: 'success',
      });
    } else {
      addQuestion(payload);
      addToast({
        title: 'Question Added',
        message: 'New MCQ item added to the examination bank.',
        type: 'success',
      });
    }
    setEditorOpen(false);
    setEditingQuestion(null);
  };

  return (
    <div className="space-y-4">
      {/* Filter & Summary Bar */}
      <div className="bg-white border border-tce-border rounded-md shadow-card p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="px-3 py-1.5 text-xs border border-tce-border rounded bg-white focus:outline-none focus:border-tce-blue w-full sm:max-w-xs"
          >
            <option value="ALL">All Examinations ({questions.length} MCQs)</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.code} — {ex.title}
              </option>
            ))}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-tce-border rounded bg-white focus:outline-none focus:border-tce-blue w-full sm:w-auto"
          >
            <option value="ALL">All Difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-tce-muted absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search question, subject, topic..."
              className="pl-8 pr-3 py-1.5 text-xs border border-tce-border rounded focus:outline-none focus:border-tce-blue w-full"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1 rounded bg-tce-surface border border-tce-border text-xs">
            Count: <strong>{filteredQuestions.length}</strong> • Total Marks:{' '}
            <strong className="text-tce-maroon">{totalMarks}</strong>
          </div>

          <button
            type="button"
            onClick={() => setShowAnswerKeys((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border border-tce-border bg-white hover:bg-tce-surface text-tce-charcoal"
          >
            {showAnswerKeys ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showAnswerKeys ? 'Hide Keys' : 'Show Keys'}
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingQuestion(null);
              setEditorOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-tce-maroon hover:bg-tce-maroon-dark text-white"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Question
          </button>
        </div>
      </div>

      {/* Question Cards List */}
      <div className="space-y-3">
        {filteredQuestions.length === 0 ? (
          <div className="bg-white border border-tce-border rounded-md p-8 text-center text-xs text-tce-muted">
            No MCQ questions match your current filters.
          </div>
        ) : (
          filteredQuestions.map((q, index) => {
            const exam = exams.find((e) => e.id === q.examId);
            return (
              <div
                key={q.id}
                className="bg-white border border-tce-border rounded-md shadow-card p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-tce-blue text-white text-[11px] font-mono font-bold">
                      #{index + 1} • {q.id}
                    </span>
                    <span className="text-xs font-semibold text-tce-blue">
                      {exam ? `${exam.code || exam.id} — ${exam.subject}` : q.examId || 'Unassigned'}
                    </span>
                    <span className="text-[11px] text-tce-muted">
                      {q.subject} • {q.topic} • {q.difficulty}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-tce-surface border border-tce-border">
                      +{q.marks} / -{q.negativeMarks} marks
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuestion(q);
                        setEditorOpen(true);
                      }}
                      className="p-1.5 rounded border border-tce-border hover:bg-tce-blue-tint text-tce-blue"
                      title="Edit question"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(q)}
                      className="p-1.5 rounded border border-tce-border hover:bg-tce-maroon-tint text-tce-maroon"
                      title="Delete question"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-sm font-medium text-tce-charcoal">{q.questionText}</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {['A', 'B', 'C', 'D'].map((optKey) => {
                    const isCorrect = showAnswerKeys && q.correctOption === optKey;
                    return (
                      <div
                        key={optKey}
                        className={`px-3 py-1.5 rounded border flex items-center justify-between gap-2 ${
                          isCorrect
                            ? 'bg-emerald-50 border-tce-green text-tce-green font-semibold'
                            : 'bg-tce-surface/60 border-tce-border text-tce-charcoal'
                        }`}
                      >
                        <span>
                          <strong>{optKey}.</strong> {q.options[optKey]}
                        </span>
                        {isCorrect && <span className="text-[10px] uppercase">Correct Key</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      <QuestionEditor
        isOpen={editorOpen}
        initialQuestion={editingQuestion}
        exams={exams}
        defaultExamId={selectedExamId === 'ALL' ? exams[0]?.id : selectedExamId}
        onSave={handleSaveQuestion}
        onClose={() => {
          setEditorOpen(false);
          setEditingQuestion(null);
        }}
      />

      <ConfirmationModal
        isOpen={Boolean(confirmDelete)}
        title="Delete Question"
        message="Are you sure you want to permanently remove this question from the Question Bank?"
        details={confirmDelete?.questionText}
        confirmLabel="Delete Question"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          deleteQuestion(confirmDelete.id);
          addToast({
            title: 'Question Removed',
            message: `Question ${confirmDelete.id} was deleted.`,
            type: 'info',
          });
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
