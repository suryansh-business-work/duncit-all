import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';

import SocialSignupForm from './social-signup.form';
import { opLink, type OpHandler } from '../../__tests__/op-link';

vi.mock('../../utils/dateFormat', () => ({ useMinSignupAge: () => 18 }));

function mount(over: Partial<Parameters<typeof SocialSignupForm>[0]> = {}, handlers: Record<string, OpHandler> = {}) {
  const ops = opLink({ SignupPolicies: () => ({ signupPolicies: [] }), ...handlers });
  const onSubmit = vi.fn();
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <SocialSignupForm
        provider="GOOGLE"
        providerName=""
        referralCode=""
        busy={false}
        errorMessage={null}
        onSubmit={onSubmit}
        {...over}
      />
    </MockedProvider>,
  );
  return { onSubmit };
}

const ready = () => waitFor(() => expect(screen.getByTestId('signup-submit')).toBeEnabled());

describe('SocialSignupForm', () => {
  it('says it is checking while the account is made', () => {
    mount({ busy: true });
    expect(screen.getByTestId('signup-submit')).toHaveTextContent('Checking');
  });

  it('submits nothing while the policies failed to load, even by Enter', async () => {
    const { onSubmit } = mount(
      {},
      {
        SignupPolicies: () => {
          throw new Error('down');
        },
      },
    );
    await screen.findByTestId('signup-error');
    fireEvent.click(screen.getByTestId('signup-consent'));
    fireEvent.submit(screen.getByTestId('social-signup-form'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a referral code of the wrong shape', async () => {
    const { onSubmit } = mount({ referralCode: 'nope' });
    await ready();
    fireEvent.click(screen.getByTestId('signup-consent'));
    fireEvent.click(screen.getByTestId('signup-submit'));
    expect(await screen.findByTestId('referralCode-error')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
