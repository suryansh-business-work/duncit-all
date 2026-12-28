// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OtpExpiry, useOtpTimer } from '../src';

let timer: ReturnType<typeof useOtpTimer>;
function Box() {
  timer = useOtpTimer();
  return (
    <>
      <OtpExpiry clock={timer.clock} />
      <button type="button" disabled={timer.waiting}>
        {timer.resendText('Send again')}
      </button>
    </>
  );
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useOtpTimer', () => {
  it('shows nothing and offers the resend before a code is sent', () => {
    render(<Box />);
    expect(screen.queryByTestId('otp-expiry')).toBeNull();
    expect(screen.getByRole('button').textContent).toBe('Send again');
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('counts the code and the wait down on screen, then says the code is over', () => {
    render(<Box />);
    act(() => timer.sent({ expires_in_minutes: 5, resend_after_seconds: 60 }));
    expect(screen.getByRole('timer').textContent).toBe('Code expires in 5:00');
    expect(screen.getByRole('button').textContent).toBe('Resend in 1:00');
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);

    act(() => vi.advanceTimersByTime(61_000));
    expect(screen.getByRole('timer').textContent).toBe('Code expires in 3:59');
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false);

    act(() => vi.advanceTimersByTime(240_000));
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('This code has expired. Ask for a new one.');
  });

  it('takes the wait from a refusal, and forgets both once the code is used', () => {
    render(<Box />);
    act(() => timer.refused({ errors: [{ extensions: { retry_after_seconds: 90 } }] }));
    expect(screen.getByRole('button').textContent).toBe('Resend in 1:30');
    act(() => timer.clear());
    expect(screen.getByRole('button').textContent).toBe('Send again');
  });
});
