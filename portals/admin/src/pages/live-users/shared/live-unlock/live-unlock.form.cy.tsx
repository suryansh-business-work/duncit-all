import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LiveUnlockForm from './live-unlock.form';
import { makeLiveLinkUnlockSchema } from './live-unlock.types';

/** Opening a password link: the shared contract, then the form. */

describe('makeLiveLinkUnlockSchema', () => {
  const schema = makeLiveLinkUnlockSchema((key) => key);

  it('needs a password, no longer than a link’s password can be', () => {
    expect(schema.safeParse({ password: 'office-tv-1' }).success).toBe(true);
    expect(schema.safeParse({ password: '' }).error?.issues[0].message).toBe('admin.liveUsers.unlock.validation.passwordRequired');
    expect(schema.safeParse({ password: 'p'.repeat(101) }).error?.issues[0].message).toBe('admin.liveUsers.share.validation.passwordTooLong');
  });
});

describe('LiveUnlockForm', () => {
  it('sends the password, and asks for one when it is empty', async () => {
    const onSubmit = vi.fn();
    render(<LiveUnlockForm busy={false} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('live-unlock-submit'));
    expect(await screen.findByText('Enter the password.')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('live-unlock-password'), { target: { value: 'office-tv-1' } });
    fireEvent.click(screen.getByTestId('live-unlock-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ password: 'office-tv-1' }, expect.anything()));
  });

  it('shows the password on request, and the server’s refusal', () => {
    render(<LiveUnlockForm busy={false} apiError="That password is not right." onSubmit={vi.fn()} />);
    expect(screen.getByTestId('live-unlock-error')).toHaveTextContent('That password is not right.');
    fireEvent.click(screen.getByTestId('live-unlock-toggle'));
    expect(screen.getByTestId('live-unlock-password')).toHaveAttribute('type', 'text');
  });
});
