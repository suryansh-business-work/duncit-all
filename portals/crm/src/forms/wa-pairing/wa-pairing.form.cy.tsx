import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WaPairingForm, waPairingSchema } from '.';

const echo = ((key: string) => key) as Parameters<typeof waPairingSchema>[0];

describe('waPairingSchema', () => {
  it('is the shared rule: digits with the country code, separators left out', () => {
    expect(waPairingSchema(echo).parse({ phone: '+91 98111-12222' })).toEqual({ phone: '919811112222' });
    expect(waPairingSchema(echo).safeParse({ phone: '98' }).success).toBe(false);
  });
});

describe('WaPairingForm', () => {
  const setup = (props: Partial<Parameters<typeof WaPairingForm>[0]> = {}) => {
    const onSubmit = vi.fn();
    render(<WaPairingForm onSubmit={onSubmit} {...props} />);
    return { onSubmit, phone: screen.getByRole('textbox', { name: /Phone number with country code/ }) };
  };

  it('submits the digits of the number', async () => {
    const { onSubmit, phone } = setup();
    fireEvent.change(phone, { target: { value: ' +91 98111 12222 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Get the code' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ phone: '919811112222' });
  });

  it('asks for a number, and for one that can exist', async () => {
    const { onSubmit, phone } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Get the code' }));
    expect(await screen.findByText(/Enter the phone number/)).toBeInTheDocument();
    fireEvent.change(phone, { target: { value: '12' } });
    expect(await screen.findByText('Enter the number with its country code, such as +91 98111 12222')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('offers a new code once there is one, and shows why one was refused', () => {
    setup({ hasCode: true, error: 'This WhatsApp number is already linked.' });
    expect(screen.getByRole('button', { name: 'Get a new code' })).toBeEnabled();
    expect(screen.getByRole('alert')).toHaveTextContent('This WhatsApp number is already linked.');
  });

  it('cannot be sent twice', () => {
    setup({ submitting: true });
    expect(screen.getByRole('button', { name: /Get the code/ })).toBeDisabled();
  });
});
