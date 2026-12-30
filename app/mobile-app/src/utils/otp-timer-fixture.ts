import type { OtpTimerView } from '@/hooks/useOtpTimer';

/**
 * A code step's clocks, standing still unless the case moves them. The clocks
 * themselves are tested in `@duncit/utils`; these suites are about what a
 * screen does with each reading.
 */
export function otpTimer(overrides: Partial<OtpTimerView> = {}): OtpTimerView {
  return {
    clock: { resendIn: 0, expiresIn: null },
    waiting: false,
    resendText: (idle) => idle,
    sent: jest.fn(),
    refused: jest.fn(),
    clear: jest.fn(),
    ...overrides,
  };
}
