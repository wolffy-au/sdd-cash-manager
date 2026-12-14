import React, { useEffect } from 'react';

type Props = {
  message: string;
  onDismiss: () => void;
  durationMs?: number;
};

/* Non-blocking: renders alongside the form that triggered it rather than
   interrupting it, and dismisses itself automatically. */
const Toast: React.FC<Props> = ({ message, onDismiss, durationMs = 4000 }) => {
  useEffect(() => {
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
  }, [onDismiss, durationMs]);

  return (
    <div className="toast" role="status">
      {message}
    </div>
  );
};

export default Toast;
