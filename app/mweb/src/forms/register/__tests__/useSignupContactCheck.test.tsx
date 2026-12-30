import '@testing-library/jest-dom/vitest';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { useForm } from 'react-hook-form';

import { useEmailAvailability, useSignupPhoneCheck } from '../useSignupContactCheck';
import { opLink, type OpHandler } from '../../../__tests__/op-link';

const wrapperFor = (handler: OpHandler) => {
  const ops = opLink({ SignupContactAvailability: handler });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      {children}
    </MockedProvider>
  );
  return { wrapper, ops };
};

describe('contact availability', () => {
  it('asks about the two boxes of a form, and answers taken', async () => {
    const { wrapper, ops } = wrapperFor(() => ({
      signupContactAvailability: { email_available: null, phone_available: false },
    }));
    const { result } = renderHook(
      () => {
        const { control } = useForm({ defaultValues: { ext: '+91', num: '9876543210' } });
        return useSignupPhoneCheck(control, { extension: 'ext', number: 'num' });
      },
      { wrapper },
    );
    await waitFor(() => expect(result.current).toBe('TAKEN'));
    expect(ops.callsTo('SignupContactAvailability')[0]?.variables).toEqual({ ext: '+91', num: '9876543210' });
  });

  it('treats an unanswered half, or no answer at all, as unknown', async () => {
    const half = wrapperFor(() => ({
      signupContactAvailability: { email_available: null, phone_available: true },
    }));
    const first = renderHook(() => useEmailAvailability('a@example.test'), { wrapper: half.wrapper });
    await waitFor(() => expect(first.result.current).toBe('UNKNOWN'));
    const none = wrapperFor(() => ({ signupContactAvailability: null }));
    const second = renderHook(() => useEmailAvailability('b@example.test'), { wrapper: none.wrapper });
    await waitFor(() => expect(second.result.current).toBe('UNKNOWN'));
  });
});
