import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { endOfDay, startOfDay } from 'date-fns';
import OfferForm from './offer.form';
import { BLANK_OFFER, makeOfferSchema, toOfferInput, toOfferValues, type OfferFormValues } from './offer.types';
import { makeOffer } from '../../../../__tests__/mocks/commission-offer.mock';

/** Reads the key and its vars back, so a message names the rule it came from. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}(${JSON.stringify(options.vars)})` : key;
const K = 'loyalty.commissionOffers';
const valid: OfferFormValues = {
  ...BLANK_OFFER,
  name: 'Diwali',
  starts_on: new Date(2030, 11, 1),
  ends_on: new Date(2030, 11, 31),
};
const errorsOf = (values: OfferFormValues, offer = makeOffer() as ReturnType<typeof makeOffer> | null) => {
  const result = makeOfferSchema(t, offer).safeParse(values);
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message]));
};

describe('makeOfferSchema', () => {
  it('accepts a named offer with a window, whole numbers and a charge', () => {
    expect(errorsOf(valid)).toEqual({});
  });

  it('asks for a name, both dates and at least one charge', () => {
    expect(errorsOf({ ...BLANK_OFFER, components: [] })).toEqual({
      name: `${K}.nameMin({"min":3})`,
      components: `${K}.componentsRequired`,
      starts_on: `${K}.startRequired`,
      ends_on: `${K}.endRequired`,
    });
  });

  it.each([['0'], ['101'], ['12.5'], ['-1'], ['']])('refuses a discount of %j', (discount_pct) => {
    expect(errorsOf({ ...valid, discount_pct })).toMatchObject({ discount_pct: `${K}.discountInvalid` });
  });

  it.each([['0'], ['101'], ['two']])('refuses %j pods per member', (pods_per_member) => {
    expect(errorsOf({ ...valid, pods_per_member }).pods_per_member).toBeTruthy();
  });

  it('refuses a window that ends before it starts, has passed, or runs over a year', () => {
    expect(errorsOf({ ...valid, ends_on: new Date(2030, 10, 30) })).toEqual({ ends_on: `${K}.endBeforeStart` });
    expect(errorsOf({ ...valid, starts_on: new Date(2020, 0, 1), ends_on: new Date(2020, 0, 2) })).toEqual({ ends_on: `${K}.endPassed` });
    expect(errorsOf({ ...valid, ends_on: new Date(2032, 0, 1) })).toEqual({ ends_on: `${K}.tooLong({"max":366})` });
  });

  it('keeps the text within the server limits', () => {
    expect(errorsOf({ ...valid, name: 'x'.repeat(81), description: 'y'.repeat(601) })).toEqual({
      name: `${K}.nameMax({"max":80})`,
      description: `${K}.descriptionMax({"max":600})`,
    });
  });

  it('only lets a published offer raise its pods', () => {
    const published = makeOffer({ status: 'ACTIVE', pods_per_member: 5 });
    expect(errorsOf({ ...valid, pods_per_member: '4' }, published)).toEqual({ pods_per_member: `${K}.podsOnlyUp({"min":5})` });
    expect(errorsOf({ ...valid, pods_per_member: '6' }, published)).toEqual({});
    expect(errorsOf({ ...valid, pods_per_member: '4' }, makeOffer())).toEqual({});
    expect(errorsOf(valid, null)).toEqual({});
  });
});

describe('offer mappers', () => {
  it('starts blank, and copies an existing offer', () => {
    expect(toOfferValues(null)).toEqual(BLANK_OFFER);
    expect(toOfferValues(makeOffer())).toMatchObject({ name: 'Diwali zero commission', discount_pct: '100', pods_per_member: '5' });
  });

  it('runs a new offer from the start of its first day to the end of its last', () => {
    const input = toOfferInput({ ...valid, components: ['CLUB_ADMIN', 'PLATFORM_FEE'] }, null);
    expect(input.starts_at).toBe(startOfDay(new Date(2030, 11, 1)).toISOString());
    expect(input.ends_at).toBe(endOfDay(new Date(2030, 11, 31)).toISOString());
    // In the order the waterfall takes them, whichever was ticked first.
    expect(input.components).toEqual(['PLATFORM_FEE', 'CLUB_ADMIN']);
  });

  it('keeps the stored instant of a day that was not moved, so a published start never looks changed', () => {
    const offer = makeOffer();
    const same = toOfferInput(toOfferValues(offer), offer);
    expect([same.starts_at, same.ends_at]).toEqual([offer.starts_at, offer.ends_at]);
    const moved = toOfferInput({ ...toOfferValues(offer), ends_on: new Date(2031, 0, 10) }, offer);
    expect(moved.ends_at).toBe(endOfDay(new Date(2031, 0, 10)).toISOString());
  });
});

describe('OfferForm', () => {
  const setup = (over: Partial<Parameters<typeof OfferForm>[0]> = {}) => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    render(<OfferForm offer={null} busy={false} onSubmit={onSubmit} onCancel={onCancel} {...over} />);
    return { onSubmit, onCancel };
  };
  const input = (testId: string) => screen.getByTestId(testId).querySelector('input, textarea') as HTMLInputElement;

  it('says what is missing and saves nothing', async () => {
    const { onSubmit } = setup();
    fireEvent.click(screen.getByTestId('offer-save'));
    expect(await screen.findByText('Use at least 3 characters.')).toBeInTheDocument();
    expect(screen.getByText('Pick a start date.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves a draft from what was typed, without an unticked charge or channel', async () => {
    const { onSubmit, onCancel } = setup();
    fireEvent.change(input('offer-name'), { target: { value: '  Diwali offer ' } });
    fireEvent.change(input('offer-discount'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2030-12-01T06:00:00.000Z' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2030-12-20T06:00:00.000Z' } });
    fireEvent.click(screen.getByLabelText('Club admin cut'));
    fireEvent.click(screen.getByLabelText('WhatsApp everyone on this offer'));
    fireEvent.click(screen.getByTestId('offer-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: 'Diwali offer',
      discount_pct: 40,
      components: ['PLATFORM_FEE', 'HOST_COMMISSION', 'VENUE_COMMISSION'],
      notify_email: true,
      notify_whatsapp: false,
    });
    fireEvent.click(screen.getByLabelText('Club admin cut'));
    expect(screen.getByLabelText('Club admin cut')).toBeChecked();
    fireEvent.click(screen.getByText('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('fixes the promise of a published offer but leaves the rest editable', () => {
    setup({ offer: makeOffer({ status: 'ACTIVE' }), errorMessage: 'Server said no' });
    expect(screen.getByText(/Members were told about this offer/)).toBeInTheDocument();
    expect(screen.getByText('Server said no')).toBeInTheDocument();
    expect(input('offer-discount')).toBeDisabled();
    expect(screen.getByLabelText('Platform fee')).toBeDisabled();
    expect(input('offer-name')).toBeEnabled();
    expect(input('offer-pods')).toBeEnabled();
    expect(screen.getByText('Save changes')).toBeInTheDocument();
  });

  it('offers no save to a read-only seat, nor on an ended offer', () => {
    setup({ offer: makeOffer(), readOnly: true });
    expect(screen.queryByTestId('offer-save')).toBeNull();
    expect(input('offer-name')).toBeDisabled();
  });

  it('locks an ended offer', () => {
    setup({ offer: makeOffer({ status: 'ENDED', state: 'ENDED' }) });
    expect(screen.queryByTestId('offer-save')).toBeNull();
    expect(input('offer-pods')).toBeDisabled();
  });
});
