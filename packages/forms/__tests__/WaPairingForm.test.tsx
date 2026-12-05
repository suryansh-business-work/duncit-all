import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { WaPairingForm, type WaPairingFormProps } from '../src';

/** Copy resolves as its key, so the assertions name WHICH line is drawn. */
const t = (key: string) => key;

const setup = (props: Partial<WaPairingFormProps> = {}) => {
  const onSubmit = vi.fn();
  render(<WaPairingForm t={t} onSubmit={onSubmit} {...props} />);
  return { onSubmit, phone: screen.getByRole('textbox', { name: /crmWaGen\.accounts\.phone/ }) };
};

describe('WaPairingForm', () => {
  it('submits the digits of the number, separators left out', async () => {
    const { onSubmit, phone } = setup();
    fireEvent.change(phone, { target: { value: ' +91 98111-12222 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'crmWaGen.accounts.getCode' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ phone: '919811112222' });
  });

  it('asks for a number, and for one that can exist, before sending anything', async () => {
    const { onSubmit, phone } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'crmWaGen.accounts.getCode' }));
    expect(await screen.findByText('crmWaGen.accounts.phoneRequired')).toBeInTheDocument();
    fireEvent.change(phone, { target: { value: '12' } });
    expect(await screen.findByText('crmWaGen.accounts.phoneInvalid')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('offers a new code once there is one, and shows why one was refused', () => {
    setup({ hasCode: true, error: 'This WhatsApp number is already linked.' });
    expect(screen.getByRole('button', { name: 'crmWaGen.accounts.newCode' })).toBeEnabled();
    expect(screen.getByRole('alert')).toHaveTextContent('This WhatsApp number is already linked.');
  });

  it('shows no alert without a refusal, and cannot be sent twice', () => {
    setup({ submitting: true });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /crmWaGen\.accounts\.getCode/ })).toBeDisabled();
  });
});
