import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import Toast from './Toast';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Toast', () => {
  test('dismisses itself after durationMs', () => {
    const onDismiss = vi.fn();
    render(<Toast message="hello" onDismiss={onDismiss} durationMs={4000} />);

    vi.advanceTimersByTime(4000);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  /* Regression: a caller re-rendering with a fresh onDismiss identity each
     time (e.g. a parent form re-rendering on every keystroke) must not
     restart the dismiss timer, or the toast would never auto-dismiss. */
  test('does not restart the timer when onDismiss changes identity on rerender', () => {
    const onDismissA = vi.fn();
    const { rerender } = render(<Toast message="hello" onDismiss={onDismissA} durationMs={4000} />);

    vi.advanceTimersByTime(3000);

    const onDismissB = vi.fn();
    rerender(<Toast message="hello" onDismiss={onDismissB} durationMs={4000} />);

    vi.advanceTimersByTime(1000);
    expect(onDismissB).toHaveBeenCalledTimes(1);
  });
});
