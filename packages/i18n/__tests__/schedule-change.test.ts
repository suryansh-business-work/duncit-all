import { describe, expect, it } from 'vitest';
import {
  BOOKING_TERMS_BUNDLE,
  createTranslator,
  flattenCatalogue,
  scheduleChangeAnswered,
  scheduleChangeCopy,
} from '../src';

const { t } = createTranslator({ locale: 'en', fallback: flattenCatalogue(BOOKING_TERMS_BUNDLE) });

const facts = {
  previousWhen: '2 Jan, 5 PM',
  previousVenue: 'Dek Cafe',
  newWhen: '3 Jan, 6 PM',
  newVenue: 'Roof Club',
  refund: '₹500',
};

describe('scheduleChangeCopy', () => {
  it('shows the old plan and the new one, with the refund before and at the confirm step', () => {
    const copy = scheduleChangeCopy(t, facts);
    expect(copy.plans).toEqual([
      { key: 'before', label: 'Before', value: '2 Jan, 5 PM, Dek Cafe' },
      { key: 'now', label: 'Now', value: '3 Jan, 6 PM, Roof Club' },
    ]);
    expect(copy.intro).toContain('get ₹500 back');
    expect(copy.confirmBody).toContain('₹500');
    expect(copy.silence).toBe('If you do nothing, you keep your spot.');
  });

  it('leaves out a venue or time that is not there', () => {
    const copy = scheduleChangeCopy(t, { ...facts, previousWhen: '', previousVenue: '', newVenue: '' });
    expect(copy.plans.map((plan) => plan.value)).toEqual(['', '3 Jan, 6 PM']);
  });

  it('promises no money when there is none to give back', () => {
    const copy = scheduleChangeCopy(t, { ...facts, refund: '' });
    expect(copy.intro).not.toMatch(/back|\{/);
    expect(copy.confirmBody).not.toMatch(/\{/);
    expect(copy.confirmBody).toContain('nothing left to refund');
  });
});

describe('scheduleChangeAnswered', () => {
  it('says what the answer did', () => {
    expect(scheduleChangeAnswered(t, 'ACCEPTED', '')).toBe('You kept your spot. See you there.');
    expect(scheduleChangeAnswered(t, 'CANCELLED', '₹500')).toContain('₹500');
    expect(scheduleChangeAnswered(t, 'CANCELLED', '')).toBe('You gave up your spot.');
  });
});
