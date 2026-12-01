import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Centralized exam activity detection hook implementing the Maximum 5 Tab Switching Rule:
 * - Uses `document.visibilitychange` (document.hidden === true) as the PRIMARY tab switch detector.
 * - Uses `window.blur`, `window.focus`, and `document.fullscreenchange` as SEPARATELY recorded
 *   monitoring events (not double-counted as additional tab switches).
 * - Escalation:
 *     1st -> Warning 1/5
 *     2nd -> Warning 2/5
 *     3rd -> Warning 3/5
 *     4th -> Warning 4/5
 *     5th -> Final Warning 5/5
 *     6th -> Automatic Session Termination via `onMaxTabSwitchesExceeded`
 */
export function useExamActivityMonitor({
  enabled = true,
  attemptId,
  student,
  exam,
  initialTabSwitches = 0,
  initialFullscreenExits = 0,
  deduplicationWindowMs = 800,
  onRecordEvent,
  onMaxTabSwitchesExceeded,
}) {
  const maxTabSwitches = Number(exam?.maxTabSwitches || 5);

  const [tabSwitchCount, setTabSwitchCount] = useState(initialTabSwitches);
  const [fullscreenExitCount, setFullscreenExitCount] = useState(initialFullscreenExits);
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));
  const [activeWarning, setActiveWarning] = useState(null);

  const tabSwitchRef = useRef(initialTabSwitches);
  const fsExitRef = useRef(initialFullscreenExits);
  const lastVisibilitySwitchTsRef = useRef(0);
  const lastFocusLossTsRef = useRef(0);
  const isHiddenRef = useRef(false);
  const terminatedRef = useRef(false);

  const onRecordRef = useRef(onRecordEvent);
  const onTerminateRef = useRef(onMaxTabSwitchesExceeded);

  useEffect(() => {
    onRecordRef.current = onRecordEvent;
  }, [onRecordEvent]);

  useEffect(() => {
    onTerminateRef.current = onMaxTabSwitchesExceeded;
  }, [onMaxTabSwitchesExceeded]);

  useEffect(() => {
    tabSwitchRef.current = initialTabSwitches;
    setTabSwitchCount(initialTabSwitches);
    fsExitRef.current = initialFullscreenExits;
    setFullscreenExitCount(initialFullscreenExits);
    terminatedRef.current = false;
  }, [attemptId, initialTabSwitches, initialFullscreenExits]);

  const getTabWarningCopy = useCallback(
    (count) => {
      if (count >= maxTabSwitches) {
        return `Final Warning ${count}/${maxTabSwitches}: One more tab switch will automatically terminate your examination attempt.`;
      }
      return `Warning ${count}/${maxTabSwitches}: You switched away from the examination tab. Maximum allowed tab switches is ${maxTabSwitches}.`;
    },
    [maxTabSwitches]
  );

  const handlePrimaryTabSwitch = useCallback(() => {
    if (!enabled || !student || !exam || terminatedRef.current) return;

    const now = Date.now();
    if (now - lastVisibilitySwitchTsRef.current < deduplicationWindowMs) {
      return;
    }
    lastVisibilitySwitchTsRef.current = now;
    isHiddenRef.current = true;

    const nextCount = tabSwitchRef.current + 1;
    tabSwitchRef.current = nextCount;
    setTabSwitchCount(nextCount);

    if (nextCount > maxTabSwitches) {
      terminatedRef.current = true;
      setActiveWarning(null);
      onTerminateRef.current?.({
        tabSwitchCount: nextCount,
        fullscreenExitCount: fsExitRef.current,
        reason: `Exceeded maximum allowed tab switches (${nextCount}/${maxTabSwitches})`,
      });
      return;
    }

    const isFinal = nextCount === maxTabSwitches;
    const label = isFinal
      ? `Tab switch ${nextCount}/${maxTabSwitches} detected (Final Warning ${nextCount}/${maxTabSwitches})`
      : `Tab switch ${nextCount}/${maxTabSwitches} detected (Warning ${nextCount}/${maxTabSwitches})`;

    setActiveWarning({
      warningNumber: nextCount,
      maxWarnings: maxTabSwitches,
      isFinal,
      title: isFinal
        ? `Final Warning ${nextCount}/${maxTabSwitches}`
        : `Warning ${nextCount}/${maxTabSwitches}`,
      message: getTabWarningCopy(nextCount),
      timestamp: new Date().toISOString(),
    });

    onRecordRef.current?.({
      attemptId,
      student,
      exam,
      eventType: 'TAB_SWITCH',
      label,
      countsAsTabSwitch: true,
    });
  }, [enabled, student, exam, attemptId, deduplicationWindowMs, maxTabSwitches, getTabWarningCopy]);

  useEffect(() => {
    if (!enabled) return undefined;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handlePrimaryTabSwitch();
      } else if (isHiddenRef.current && !terminatedRef.current && student && exam) {
        isHiddenRef.current = false;
        onRecordRef.current?.({
          attemptId,
          student,
          exam,
          eventType: 'STUDENT_RETURNED',
          label: 'Student returned to examination tab',
        });
      }
    };

    // Focus loss recorded separately (NOT added to tabSwitchCount to avoid double-counting)
    const handleBlur = () => {
      if (terminatedRef.current || !student || !exam) return;
      const now = Date.now();
      if (document.hidden || now - lastVisibilitySwitchTsRef.current < deduplicationWindowMs) {
        return; // same occurrence as visibilitychange
      }
      if (now - lastFocusLossTsRef.current < deduplicationWindowMs) return;
      lastFocusLossTsRef.current = now;

      onRecordRef.current?.({
        attemptId,
        student,
        exam,
        eventType: 'WINDOW_FOCUS_LOST',
        label: 'Browser window focus lost',
        countsAsFocusLoss: true,
      });
    };

    const handleFocus = () => {
      if (terminatedRef.current || !student || !exam || document.hidden) return;
      onRecordRef.current?.({
        attemptId,
        student,
        exam,
        eventType: 'STUDENT_RETURNED',
        label: 'Browser window focus restored',
      });
    };

    // Fullscreen exit recorded separately from tab switches
    const handleFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs && !terminatedRef.current && student && exam) {
        const nextFs = fsExitRef.current + 1;
        fsExitRef.current = nextFs;
        setFullscreenExitCount(nextFs);

        onRecordRef.current?.({
          attemptId,
          student,
          exam,
          eventType: 'FULLSCREEN_EXITED',
          label: `Fullscreen mode exited (Count: ${nextFs})`,
          countsAsFullscreenExit: true,
        });
      }
    };

    const handlePageHide = () => {
      if (!terminatedRef.current && student && exam) {
        onRecordRef.current?.({
          attemptId,
          student,
          exam,
          eventType: 'PAGE_HIDE',
          label: 'Examination page hidden or disconnected',
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [enabled, student, exam, attemptId, deduplicationWindowMs, handlePrimaryTabSwitch]);

  const enterFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
        if (student && exam) {
          onRecordRef.current?.({
            attemptId,
            student,
            exam,
            eventType: 'FULLSCREEN_ENTERED',
            label: 'Fullscreen mode entered',
          });
        }
        return true;
      }
      return Boolean(document.fullscreenElement);
    } catch {
      return false;
    }
  }, [attemptId, student, exam]);

  const dismissWarning = useCallback(() => {
    setActiveWarning(null);
  }, []);

  return {
    tabSwitchCount,
    maxTabSwitches,
    fullscreenExitCount,
    isFullscreen,
    activeWarning,
    dismissWarning,
    enterFullscreen,
  };
}
