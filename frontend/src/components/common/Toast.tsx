import React, { useEffect, useRef } from 'react';

type Props = {
  message: string;
  onDismiss: () => void;
  durationMs?: number;
};

/* Non-blocking: renders alongside the form that triggered it rather than
   interrupting it, and dismisses itself automatically. */
const Toast: React.FC<Props> = ({ message, onDismiss, durationMs = 4000 }) => {
  // Keep the latest onDismiss in a ref so the caller passing a fresh arrow
  // function on every render (e.g. a parent form re-rendering on keystrokes)
  // doesn't restart the dismiss timer each time.
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    const timer = setTimeout(() => onDismissRef.current(), durationMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message, durationMs]);

  return (
    <div className="toast" role="status">
      {message}
    </div>
  );
};

export default Toast;
