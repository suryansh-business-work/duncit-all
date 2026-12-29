import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';

import RegisterForm from './register.form';
import { quickSignupDefaults, type QuickSignupValues } from './register.types';
import { opLink, type OpHandler } from '../../__tests__/op-link';

vi.mock('../../utils/dateFormat', () => ({ useMinSignupAge: () => 18 }));

const FILLED: QuickSignupValues = {
  ...quickSignupDefaults,
  name: 'Asha',
  identifier: 'asha@example.test',
  password: 'longenough',
  consent: true,
};

const policies: OpHandler = () => ({ signupPolicies: [] });

function mount(over: Partial<Parameters<typeof RegisterForm>[0]> = {}, handlers: Record<string, OpHandler> = {}) {
  const ops = opLink({
    SignupPolicies: policies,
    SignupContactAvailability: () => ({
      signupContactAvailability: { email_available: true, phone_available: true },
    }),
    ...handlers,
  });
  const onSubmit = vi.fn();
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <RegisterForm initialValues={FILLED} busy={false} errorMessage={null} onSubmit={onSubmit} {...over} />
    </MockedProvider>,
  );
  return { onSubmit, ops };
}

const ready = () => waitFor(() => expect(screen.getByTestId('signup-submit')).toBeEnabled());

describe('RegisterForm', () => {
  it('hands up the answers, with no policy id when Legal lists none', async () => {
    const { onSubmit } = mount();
    await screen.findByText('This email is free to use');
    await ready();
    fireEvent.click(screen.getByTestId('signup-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Asha' }), []));
  });

  it('says it is checking while the account is made', () => {
    mount({ busy: true });
    expect(screen.getByTestId('signup-submit')).toHaveTextContent('Checking');
    expect(screen.getByTestId('signup-submit')).toBeDisabled();
  });

  it('submits nothing, even by Enter, while the policies failed to load', async () => {
    const { onSubmit } = mount(
      {},
      {
        SignupPolicies: () => {
          throw new Error('down');
        },
      },
    );
    await screen.findByTestId('signup-error');
    fireEvent.submit(screen.getByTestId('register-form'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a referral code of the wrong shape, beside its box', async () => {
    const { onSubmit } = mount();
    await ready();
    fireEvent.click(screen.getByTestId('signup-have-referral'));
    fireEvent.change(screen.getByTestId('field-referralCode'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByTestId('signup-submit'));
    expect(await screen.findByTestId('referralCode-error')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
