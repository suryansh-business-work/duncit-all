import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import OfferNotificationForm, { durationMinutes, toSendInput } from '.';
import { BLANK_OFFER_NOTIFICATION, makeOfferNotificationSchema, type OfferNotificationValues } from './offer-notification.types';
import { renderWithProviders } from '../../../../__tests__/testkit';

/** Reads the key back, so a message names the rule it came from. */
const t = (key: string) => key;
const K = 'loyalty.offerNotifications';
const member = { id: 'u1', full_name: 'Meera Nair', email: 'meera@example.test', phone: '', balance: 0 };
const valid: OfferNotificationValues = {
  ...BLANK_OFFER_NOTIFICATION,
  title: 'Book your pod',
  message: 'Save 10%',
  code: 'pod10',
  discount_pct: '10',
  duration: '2',
};
const errorsOf = (over: Partial<OfferNotificationValues>) => {
  const result = makeOfferNotificationSchema(t).safeParse({ ...valid, ...over });
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message]));
};

describe('makeOfferNotificationSchema', () => {
  it('accepts a filled offer and upper-cases its code', () => {
    const result = makeOfferNotificationSchema(t).safeParse(valid);
    expect(result.success && result.data.code).toBe('POD10');
  });

  it.each([
    [{ title: ' ' }, { title: `${K}.titleRequired` }],
    [{ title: 'x'.repeat(66) }, { title: `${K}.titleTooLong` }],
    [{ message: '' }, { message: `${K}.messageRequired` }],
    [{ message: 'x'.repeat(161) }, { message: `${K}.messageTooLong` }],
    [{ code: 'NO SPACES' }, { code: `${K}.codeInvalid` }],
    [{ discount_pct: '101' }, { discount_pct: `${K}.discountInvalid` }],
    [{ discount_pct: '1.5' }, { discount_pct: `${K}.discountInvalid` }],
    [{ duration: '' }, { duration: `${K}.durationInvalid` }],
    [{ duration: '0' }, { duration: `${K}.durationInvalid` }],
    [{ duration: '31', unit: 'DAYS' as const }, { duration: `${K}.durationInvalid` }],
    [{ audience: 'CITY' as const }, { location_id: `${K}.cityRequired` }],
    [{ audience: 'MEMBERS' as const }, { members: `${K}.membersRequired` }],
    [{ members: Array.from({ length: 501 }, () => member) }, { members: `${K}.membersTooMany` }],
    [{ per_user_limit: '0' }, { per_user_limit: `${K}.limitInvalid` }],
    [{ max_uses: 'many' }, { max_uses: `${K}.limitInvalid` }],
    [{ min_order_amount: '-1' }, { min_order_amount: `${K}.minOrderInvalid` }],
  ])('refuses %j', (over, errors) => {
    expect(errorsOf(over)).toEqual(errors);
  });

  it('takes blank limits as no limit', () => {
    expect(errorsOf({ per_user_limit: '', max_uses: '', min_order_amount: '' })).toEqual({});
  });
});

describe('toSendInput', () => {
  it('sends minutes, numbers and only the chosen audience', () => {
    expect(durationMinutes({ duration: '3', unit: 'DAYS' })).toBe(4320);
    expect(toSendInput({ ...valid, location_id: 'c1', members: [member], max_uses: '50' }, 'key-1')).toEqual({
      request_key: 'key-1',
      title: 'Book your pod',
      message: 'Save 10%',
      code: 'pod10',
      discount_pct: 10,
      duration_minutes: 120,
      audience: 'ALL',
      location_id: null,
      member_ids: null,
      per_user_limit: 1,
      max_uses: 50,
      min_order_amount: null,
    });
    expect(toSendInput({ ...valid, audience: 'CITY', location_id: 'c1' }, 'k').location_id).toBe('c1');
    expect(toSendInput({ ...valid, audience: 'MEMBERS', members: [member] }, 'k').member_ids).toEqual(['u1']);
  });
});

describe('OfferNotificationForm', () => {
  const type = (name: RegExp, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });

  it('says what is missing and hands nothing on', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<OfferNotificationForm onSubmit={onSubmit} busy={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send notification' }));
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument();
    expect(screen.getByText('Enter a message.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('hands on checked values', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<OfferNotificationForm onSubmit={onSubmit} busy={false} />);
    type(/^Notification title/, 'Book your pod');
    type(/^Message/, 'Save 10%');
    type(/^Coupon code/, 'pod10');
    type(/^Discount/, '10');
    type(/^Ends in/, '2');
    fireEvent.click(screen.getByRole('button', { name: 'Send notification' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ code: 'POD10', unit: 'HOURS', audience: 'ALL' });
  });

  it('holds the button while a send is under way', () => {
    renderWithProviders(<OfferNotificationForm onSubmit={vi.fn()} busy />);
    expect(screen.getByRole('button', { name: 'Send notification' })).toBeDisabled();
  });
});
