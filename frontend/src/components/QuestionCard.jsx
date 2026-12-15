import React from 'react';
import { Bookmark } from 'lucide-react';

export default function QuestionCard({
  question,
  index,
  total,
  selectedOption,
  isMarkedForReview,
  onSelectOption,
  onToggleReview,
  onClearResponse,
  allowClear = true,
  disabled = false,
}) {
  if (!question) return null;

  const optionKeys = ['A', 'B', 'C', 'D'];

  return (
    <div className="bg-white border border-tce-border rounded-md shadow-card p-3.5 sm:p-5 flex flex-col gap-3.5 sm:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-tce-border">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="px-2.5 py-0.5 rounded bg-tce-blue text-white text-xs font-heading font-bold">
            Question {index + 1} of {total}
          </span>
          <span className="text-xs text-tce-muted font-medium break-words">
            {question.subject}
            {question.topic ? ` • ${question.topic}` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="px-2 py-0.5 rounded bg-tce-surface border border-tce-border text-tce-charcoal font-medium">
            +{question.marks} Marks
          </span>
          {Number(question.negativeMarks) > 0 && (
            <span className="px-2 py-0.5 rounded bg-tce-maroon-tint border border-red-200 text-tce-maroon font-medium">
              -{question.negativeMarks} Negative
            </span>
          )}
        </div>
      </div>

      <div className="text-sm sm:text-[15px] font-medium text-tce-charcoal leading-relaxed break-words">
        {question.questionText}
      </div>

      <div className="space-y-2.5">
        {optionKeys.map((key) => {
          const isSelected = selectedOption === key;
          return (
            <label
              key={key}
              className={`flex items-start gap-3 min-h-[48px] p-3 sm:p-3.5 rounded-md border transition-colors ${
                disabled ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
              } ${
                isSelected
                  ? 'border-tce-maroon bg-tce-maroon-tint/70'
                  : 'border-tce-border hover:border-tce-blue/50 hover:bg-tce-surface/70'
              }`}
            >
              <input
                type="radio"
                name={`question-${question.id}`}
                value={key}
                checked={isSelected}
                disabled={disabled}
                onChange={() => !disabled && onSelectOption(question.id, key)}
                className="sr-only"
              />
              <span
                className={`w-6 h-6 rounded-full text-xs font-heading font-bold flex items-center justify-center shrink-0 border ${
                  isSelected
                    ? 'bg-tce-maroon text-white border-tce-maroon'
                    : 'bg-white text-tce-charcoal border-tce-border'
                }`}
              >
                {key}
              </span>
              <span className="text-sm text-tce-charcoal leading-snug pt-0.5 break-words min-w-0">
                {question.options[key]}
              </span>
            </label>
          );
        })}
      </div>

      <div className="pt-3 border-t border-tce-border flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onToggleReview(question.id)}
          className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded text-xs font-medium border transition-colors disabled:opacity-50 ${
            isMarkedForReview
              ? 'bg-tce-purple-tint border-tce-purple text-tce-purple'
              : 'bg-white border-tce-border text-tce-charcoal hover:bg-tce-surface'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          {isMarkedForReview ? 'Marked for Review' : 'Mark for Review'}
        </button>

        {allowClear && selectedOption && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onClearResponse(question.id)}
            className="text-xs font-medium text-tce-muted hover:text-tce-maroon underline disabled:opacity-50"
          >
            Clear Selection
          </button>
        )}
      </div>
    </div>
  );
}
