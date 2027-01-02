import { renderHook } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';

import { useContactSummary } from '../useContactSummary';
import type { CheckoutContact, CheckoutForm } from '../queries';

const summary = (form: Partial<CheckoutForm>, contact: Partial<CheckoutContact> | null) =>
  renderHook(() => {
    const { control } = useForm<CheckoutForm>({ defaultValues: form });
    return useContactSummary(control, contact as CheckoutContact | null);
  }).result.current;

const FORM = { full_name: 'Form Name', email: 'form@example.com', phone_extension: '+44', phone_number: '700' };

describe('useContactSummary', () => {
  it('shows the loaded account’s contact over the form’s', () => {
    expect(
      summary(FORM, { fullName: 'Asha Rao', email: 'asha@example.com', phoneExtension: '+91', phoneNumber: '98765' })
    ).toEqual({ name: 'Asha Rao', email: 'asha@example.com', phone: '+91 98765' });
  });

  it('falls back to the form while the account has not answered', () => {
    expect(summary(FORM, null)).toEqual({ name: 'Form Name', email: 'form@example.com', phone: '+44 700' });
  });

  it('answers empty text when neither knows anything', () => {
    expect(summary({}, null)).toEqual({ name: '', email: '', phone: '' });
  });

  it('is no phone line with a code and no number', () => {
    expect(summary({ phone_extension: '+91' }, null).phone).toBe('');
  });

  it('keeps a number that has no code', () => {
    expect(summary({ phone_number: '98765' }, null).phone).toBe('98765');
  });
});
