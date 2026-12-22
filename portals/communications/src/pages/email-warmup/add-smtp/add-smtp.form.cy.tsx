import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AddSmtpForm from './add-smtp.form';
import { ADD_SMTP_DEFAULTS, makeAddSmtpSchema } from './add-smtp.types';

const t = (key: string) => key;
const SENDERS = [
  { id: 'p1', name: 'Duncit', from_address: 'no-reply@duncit.test' },
  { id: 'p2', name: 'Billing', from_address: 'billing@duncit.test' },
];

describe('makeAddSmtpSchema', () => {
  const schema = makeAddSmtpSchema(t);

  it('starts with no sender picked, which it refuses', () => {
    expect(ADD_SMTP_DEFAULTS).toEqual({ provider_id: '' });
    const result = schema.safeParse(ADD_SMTP_DEFAULTS);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: ['provider_id'], message: 'emailWarmup.smtp.pickSender' });
  });

  it('refuses a blank id and accepts a picked one', () => {
    expect(schema.safeParse({ provider_id: '   ' }).success).toBe(false);
    expect(schema.safeParse({ provider_id: 'p1' })).toEqual({ success: true, data: { provider_id: 'p1' } });
  });
});

describe('AddSmtpForm', () => {
  const setup = (busy = false) => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    render(<AddSmtpForm senders={SENDERS} busy={busy} onSubmit={onSubmit} onCancel={onCancel} />);
    return { onSubmit, onCancel };
  };

  it('lists every sender by name and address', async () => {
    setup();
    expect(screen.getByText(/A sender from Tech › Environment/)).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Email sender/ }));
    expect(await screen.findByRole('option', { name: 'Duncit (no-reply@duncit.test)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Billing (billing@duncit.test)' })).toBeInTheDocument();
  });

  it('names the missing sender instead of submitting', async () => {
    const { onSubmit } = setup();
    fireEvent.click(screen.getByTestId('warmup-smtp-submit'));
    expect(await screen.findByText('Pick an email sender.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits the picked sender', async () => {
    const { onSubmit } = setup();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Email sender/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Duncit (no-reply@duncit.test)' }));
    fireEvent.click(screen.getByTestId('warmup-smtp-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({ provider_id: 'p1' });
  });

  it('cancels, and blocks a second submit while one is in flight', () => {
    const { onCancel } = setup(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('warmup-smtp-submit')).toBeDisabled();
  });
});
