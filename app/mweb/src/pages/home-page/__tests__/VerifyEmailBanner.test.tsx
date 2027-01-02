/** Home's "verify your email" card. */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import VerifyEmailBanner from '../VerifyEmailBanner';

describe('VerifyEmailBanner', () => {
  it('is one button that says what it asks and opens verification', () => {
    const onOpen = vi.fn();
    render(<VerifyEmailBanner onOpen={onOpen} />);
    const banner = screen.getByRole('button', { name: 'Verify your email' });
    expect(banner).toBe(screen.getByTestId('verify-email-banner'));
    fireEvent.click(banner);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
