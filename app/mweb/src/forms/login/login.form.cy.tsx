import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import LoginForm from './login.form';

function mount(over: Partial<Parameters<typeof LoginForm>[0]> = {}) {
  const onSubmit = vi.fn();
  render(
    <LoginForm username="asha@example.test" loading={false} errorMessage={null} onSubmit={onSubmit} {...over} />,
  );
  return onSubmit;
}

const type = (value: string) => fireEvent.change(screen.getByTestId('field-password'), { target: { value } });

describe('LoginForm', () => {
  it('hands up a password of eight characters', async () => {
    const onSubmit = mount();
    type('longenough');
    fireEvent.click(screen.getByTestId('login-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ password: 'longenough' }, expect.anything()));
  });

  it('refuses a shorter one beside its box', async () => {
    const onSubmit = mount();
    type('short');
    fireEvent.click(screen.getByTestId('login-submit'));
    await waitFor(() => expect(screen.getByTestId('field-password')).toHaveAttribute('aria-invalid', 'true'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the server refusal, and says it is checking while it asks', () => {
    mount({ errorMessage: 'That password is not right', loading: true });
    expect(screen.getByText('That password is not right')).toBeInTheDocument();
    expect(screen.getByTestId('login-submit')).toHaveTextContent('Checking');
    expect(screen.getByTestId('login-submit')).toBeDisabled();
  });
});
