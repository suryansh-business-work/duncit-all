/**
 * The staff screen's sign-in form on its own: the console sign-in rules (an
 * e-mail and a password, nothing more), what it hands on, and its controls.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import KitchenSignInForm from './kitchen-sign-in.form';
import { kitchenSignInDefaults, makeKitchenSignInSchema } from './kitchen-sign-in.types';

afterEach(cleanup);

// The key comes back as the message, so a test reads which rule refused.
const t = (key: string) => key;

describe('makeKitchenSignInSchema', () => {
  it('needs both boxes, and a real address', () => {
    const empty = makeKitchenSignInSchema(t).safeParse(kitchenSignInDefaults);
    const messages = empty.success ? [] : empty.error.issues.map((issue) => issue.message);
    expect(messages).toContain('session.login.emailRequired');
    expect(messages).toContain('session.login.passwordRequired');
    const badAddress = makeKitchenSignInSchema(t).safeParse({ email: 'chef@', password: 'x' });
    expect(badAddress.success ? [] : badAddress.error.issues.map((issue) => issue.message)).toEqual(['session.login.emailInvalid']);
  });

  it('trims the address and takes any password the owner set', () => {
    expect(makeKitchenSignInSchema(t).parse({ email: ' chef@cafe.in ', password: 'p' })).toEqual({ email: 'chef@cafe.in', password: 'p' });
  });
});

describe('KitchenSignInForm', () => {
  const mount = (apiError: string | null = null) => {
    const onSubmit = vi.fn();
    render(<KitchenSignInForm busy={false} apiError={apiError} onSubmit={onSubmit} />);
    return onSubmit;
  };

  it('hands on the e-mail and password typed', async () => {
    const onSubmit = mount();
    fireEvent.change(screen.getByTestId('kitchen-sign-in-email'), { target: { value: 'chef@cafe.in' } });
    fireEvent.change(screen.getByTestId('kitchen-sign-in-password'), { target: { value: 'tandoor-42' } });
    fireEvent.click(screen.getByTestId('kitchen-sign-in-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ email: 'chef@cafe.in', password: 'tandoor-42' });
  });

  it('asks the server nothing for an empty form', async () => {
    const onSubmit = mount();
    fireEvent.click(screen.getByTestId('kitchen-sign-in-submit'));
    expect(await screen.findAllByText(/required/i)).not.toHaveLength(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows why the last attempt failed above the boxes', () => {
    mount('That e-mail or password is not right');
    expect(screen.getByTestId('kitchen-sign-in-error').textContent).toBe('That e-mail or password is not right');
  });
});
