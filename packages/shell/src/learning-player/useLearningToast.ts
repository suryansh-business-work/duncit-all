import { useCallback, useEffect, useRef, useState } from 'react';

export interface LearningToastMessage {
  text: string;
  /** One button on the toast, e.g. "Start over". */
  action?: { label: string; run: () => void };
}

/** How long a toast stays, in ms: long enough for a screen reader to speak it. */
export const TOAST_MS = 3500;

/** The short message over the video (language changed, resumed, snapshot saved): one at a time. */
export function useLearningToast() {
  const [message, setMessage] = useState<LearningToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setMessage(null);
  }, []);

  const show = useCallback(
    (text: string, action?: LearningToastMessage['action']) => {
      if (timer.current) clearTimeout(timer.current);
      setMessage({ text, action });
      timer.current = setTimeout(dismiss, TOAST_MS);
    },
    [dismiss],
  );

  useEffect(() => dismiss, [dismiss]);

  return { message, show, dismiss };
}
