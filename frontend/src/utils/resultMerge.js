import { formatRegisterNumber, resolveResultRegisterNumber } from './pdfGenerator';

export function buildExamLookupAliases(exam) {
  if (!exam) return new Set();
  const aliases = new Set();
  if (exam.id) aliases.add(String(exam.id));
  if (exam.mongoId) aliases.add(String(exam.mongoId));
  if (exam.externalId) aliases.add(String(exam.externalId));
  return aliases;
}

export function matchesExamIdentifier(result, examFilter, examsList = []) {
  if (!examFilter || examFilter === 'ALL') return true;
  const targetStr = String(examFilter);

  const selectedExam = examsList.find(
    (ex) =>
      String(ex.id) === targetStr ||
      String(ex.mongoId || '') === targetStr ||
      String(ex.externalId || '') === targetStr
  );

  const aliases = selectedExam ? buildExamLookupAliases(selectedExam) : new Set([targetStr]);

  return (
    aliases.has(String(result.examId || '')) ||
    aliases.has(String(result.examMongoId || '')) ||
    aliases.has(String(result.examExternalId || ''))
  );
}

function sameExamBetween(localResult, backendResult) {
  const localEx = String(localResult.examId || '');
  return (
    localEx === String(backendResult.examId || '') ||
    localEx === String(backendResult.examMongoId || '') ||
    localEx === String(backendResult.examExternalId || '')
  );
}

function sameStudentBetween(localResult, backendResult) {
  if (localResult.email && backendResult.email) {
    if (localResult.email.toLowerCase() === backendResult.email.toLowerCase()) return true;
  }
  return Boolean(
    localResult.studentId &&
      backendResult.studentId &&
      String(localResult.studentId) === String(backendResult.studentId)
  );
}

export function mergeExamsWithBackend(backendExams = [], localExams = []) {
  const merged = [];
  const seenAliases = new Set();

  const registerAliases = (ex) => {
    if (ex.id) seenAliases.add(String(ex.id));
    if (ex.mongoId) seenAliases.add(String(ex.mongoId));
    if (ex.externalId) seenAliases.add(String(ex.externalId));
  };

  localExams.forEach((lex) => {
    const matchBackend = backendExams.find(
      (bex) =>
        String(bex.id) === String(lex.id) ||
        String(bex.externalId) === String(lex.id) ||
        String(bex.mongoId) === String(lex.id)
    );
    const combined = matchBackend
      ? {
          ...matchBackend,
          ...lex,
          mongoId: matchBackend.mongoId,
          externalId: matchBackend.externalId || lex.id,
        }
      : lex;
    merged.push(combined);
    registerAliases(combined);
  });

  backendExams.forEach((bex) => {
    const already =
      seenAliases.has(String(bex.id)) ||
      seenAliases.has(String(bex.mongoId || '')) ||
      seenAliases.has(String(bex.externalId || ''));
    if (!already) {
      merged.push(bex);
      registerAliases(bex);
    }
  });

  return merged;
}

export function mergeResultsWithBackend({
  backendResults = [],
  localResults = [],
  registerDirectory = null,
} = {}) {
  const merged = [];
  const usedLocalIndices = new Set();

  backendResults.forEach((bRes) => {
    // Match corresponding local result if present (by backendAttemptId or exam+student+attemptNumber)
    let matchedIdx = localResults.findIndex(
      (lRes, idx) =>
        !usedLocalIndices.has(idx) &&
        lRes.backendAttemptId &&
        String(lRes.backendAttemptId) === String(bRes.backendAttemptId || bRes.attemptId)
    );

    if (matchedIdx < 0) {
      matchedIdx = localResults.findIndex(
        (lRes, idx) =>
          !usedLocalIndices.has(idx) &&
          sameExamBetween(lRes, bRes) &&
          sameStudentBetween(lRes, bRes) &&
          Number(lRes.attemptNumber || 1) === Number(bRes.attemptNumber || 1)
      );
    }

    const matchedLocal = matchedIdx >= 0 ? localResults[matchedIdx] : null;
    if (matchedIdx >= 0) usedLocalIndices.add(matchedIdx);

    const enrichedFromDirectory = resolveResultRegisterNumber(bRes, registerDirectory);

    if (!bRes.hasEvaluatedScore && matchedLocal) {
      merged.push({
        ...enrichedFromDirectory,
        correctAnswers: matchedLocal.correctAnswers,
        wrongAnswers: matchedLocal.wrongAnswers,
        unansweredQuestions: matchedLocal.unansweredQuestions,
        obtainedMarks: matchedLocal.obtainedMarks,
        maxMarks: matchedLocal.maxMarks,
        percentage: matchedLocal.percentage,
        passed: matchedLocal.passed,
        hasEvaluatedScore: true,
        id: matchedLocal.id || enrichedFromDirectory.id,
      });
    } else {
      merged.push({
        ...enrichedFromDirectory,
        registerNumber: formatRegisterNumber(enrichedFromDirectory.registerNumber),
      });
    }
  });

  // Include any local-only results that don't yet have a backend attempt row
  localResults.forEach((lRes, idx) => {
    if (!usedLocalIndices.has(idx)) {
      merged.push(resolveResultRegisterNumber(lRes, registerDirectory));
    }
  });

  return merged;
}
