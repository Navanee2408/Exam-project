import { useEffect, useRef, useState } from 'react';

/**
 * Countdown timer hook for examination sessions.
 * Automatically invokes `onExpire` once when remaining seconds reaches 0.
 */
export function useCountdownTimer({ durationMinutes, enabled = true, onExpire }) {
  const [secondsLeft, setSecondsLeft] = useState(() => Math.max(60, durationMinutes * 60));
  const expiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    setSecondsLeft(Math.max(60, durationMinutes * 60));
    expiredRef.current = false;
  }, [durationMinutes]);

  useEffect(() => {
    if (!enabled) return undefined;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!expiredRef.current) {
            expiredRef.current = true;
            onExpireRef.current?.();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [enabled]);

  return {
    secondsLeft,
    isCritical: secondsLeft <= 300,
    isUrgent: secondsLeft <= 60,
  };
}
