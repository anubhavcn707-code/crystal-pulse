import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Rate-limits an AI button for `durationMs` (default 2000ms) after each click.
 */
export function useCooldown(durationMs = 2000) {
  const [isCoolingDown, setIsCoolingDown] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const triggerCooldown = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    setIsCoolingDown(true);
    timerRef.current = setTimeout(() => {
      setIsCoolingDown(false);
      timerRef.current = null;
    }, durationMs);
  }, [durationMs]);

  return { isCoolingDown, triggerCooldown };
}
