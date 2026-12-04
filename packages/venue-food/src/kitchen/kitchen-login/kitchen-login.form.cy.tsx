/**
 * The staff screen login form on its own: what it refuses before the server is
 * asked, what it hands on, and its show-password and cancel controls.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import KitchenLoginForm from './kitchen-login.form';

const inputOf = (testId: string) => screen.getByTestId(testId).querySelector('input') as HTMLInputElement;

const fill = (email: string, password: string, confirm = password) => {
  fireEvent.change(inputOf('kitchen-login-email'), { target: { value: email } });
  fireEvent.change(inputOf('kitchen-login-password'), { target: { value: password } });
  fireEvent.change(inputOf('kitchen-login-confirm'), { target: { value: confirm } });
  fireEvent.click(screen.getByTestId('kitchen-login-save'));
};

const mount = (props: Partial<Parameters<typeof KitchenLoginForm>[0]> = {}) => {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(<KitchenLoginForm busy={false} onSubmit={onSubmit} onCancel={onCancel} {...props} />);
  return { onSubmit, onCancel };
};

describe('KitchenLoginForm', () => {
  it('hands on the e-mail and the password once both boxes match', async () => {
    const { onSubmit } = mount();
    fill(' tv@cafe.in ', 'tandoor-42');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ email: 'tv@cafe.in', new_password: 'tandoor-42', confirm_password: 'tandoor-42' });
  });

  it('keeps an existing e-mail in the box and asks for the password again', () => {
    mount({ email: 'chef@cafe.in' });
    expect(inputOf('kitchen-login-email')).toHaveValue('chef@cafe.in');
    expect(inputOf('kitchen-login-password')).toHaveValue('');
  });

  it('refuses passwords that do not match, under the confirm box', async () => {
    const { onSubmit } = mount();
    fill('owner@cafe.in', 'tandoor-42', 'tandoor-43');
    expect(await within(screen.getByTestId('kitchen-login-confirm')).findByText('Passwords do not match')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses an address the server would refuse and a short password', async () => {
    const { onSubmit } = mount();
    fill('owner@cafe', 'short');
    expect(await within(screen.getByTestId('kitchen-login-email')).findByText('Enter a valid e-mail address')).toBeInTheDocument();
    expect(within(screen.getByTestId('kitchen-login-password')).getByText('Min 8 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the password while it is typed, on request', () => {
    mount();
    expect(inputOf('kitchen-login-password')).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByTestId('kitchen-login-toggle-password'));
    expect(inputOf('kitchen-login-password')).toHaveAttribute('type', 'text');
    expect(inputOf('kitchen-login-confirm')).toHaveAttribute('type', 'text');
  });

  it('shows the server’s refusal and lets the owner back out', () => {
    const { onCancel } = mount({ apiError: 'Not your venue' });
    expect(screen.getByText('Not your venue')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
