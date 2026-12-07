import { describe, expect, it, vi } from 'vitest';
import { initialFlow, type FlowState, type Step } from '../src/flow';
import { bookingView } from '../src/react/bookingView';
import type { BookingFlowApi } from '../src/react/useBookingFlow';
import { copy, DETAILS } from './fixtures';

const BOOKED = { booked_as: 'GUEST' as const, meeting: { id: 'm1', request_no: 'DUN-1', requested_at: null } };

const api = (step: Step, flow: Partial<FlowState> = {}, extra: Partial<BookingFlowApi> = {}): BookingFlowApi => ({
  flow: { ...initialFlow(), ...flow },
  step,
  busy: false,
  notice: null,
  booking: null,
  goTo: vi.fn(),
  onCategory: vi.fn(),
  onAnswers: vi.fn(),
  onSurveyDone: vi.fn(),
  onSlot: vi.fn(),
  onDetails: vi.fn(),
  onEmailVerified: vi.fn(),
  onWhatsAppVerified: vi.fn(),
  ...extra,
});

describe('bookingView progress and the way back', () => {
  it("counts the host's steps and places the visitor on theirs", () => {
    const view = bookingView('HOST', api('slot'), copy, []);
    expect(view.steps).toEqual(['category', 'slot', 'details', 'email']);
    expect(view.current).toBe(1);
  });

  it('goes back to the step before, and offers no way back from the first', () => {
    const flowApi = api('slot');
    const view = bookingView('HOST', flowApi, copy, []);
    view.back('slot')?.();
    expect(flowApi.goTo).toHaveBeenCalledWith('category');
    expect(view.back('category')).toBeNull();
  });
});

describe('bookingView confirmation', () => {
  it('confirms only a finished flow that has both the booking and the details', () => {
    expect(bookingView('HOST', api('done', { details: DETAILS, slot: 'S' }, { booking: BOOKED }), copy, []).done).toEqual({ booking: BOOKED, slot: 'S', email: DETAILS.email });
    expect(bookingView('HOST', api('done', { details: null }, { booking: BOOKED }), copy, []).done).toBeNull();
    expect(bookingView('HOST', api('done', { details: DETAILS }), copy, []).done).toBeNull();
    expect(bookingView('HOST', api('email', { details: DETAILS }, { booking: BOOKED }), copy, []).done).toBeNull();
  });
});

describe('bookingView notice', () => {
  it('shows the notice above every step except the ones that show it inline', () => {
    const inline: Step[] = ['slot', 'details'];
    expect(bookingView('HOST', api('email', {}, { notice: 'Try again' }), copy, inline).notice).toBe('Try again');
    expect(bookingView('HOST', api('slot', {}, { notice: 'Try again' }), copy, inline).notice).toBeNull();
    expect(bookingView('HOST', api('details', {}, { notice: 'Try again' }), copy, inline).notice).toBeNull();
    expect(bookingView('HOST', api('details', {}, { notice: 'Try again' }), copy, ['slot']).notice).toBe('Try again');
    expect(bookingView('HOST', api('email'), copy, inline).notice).toBeNull();
  });
});

describe('bookingView busy line', () => {
  it("says it is loading while a freelancer's survey is looked up, before any proof", () => {
    const view = bookingView('FREELANCER', api('slot', {}, { busy: true }), copy, []);
    expect(view).toMatchObject({ resolving: true, busyLabel: copy.loading });
  });

  it('says the booking is on its way while sending, even from the slot once the email is proven', () => {
    expect(bookingView('HOST', api('slot', { emailToken: 'proof' }, { busy: true }), copy, [])).toMatchObject({ resolving: false, busyLabel: copy.booking });
    expect(bookingView('HOST', api('details', {}, { busy: true }), copy, []).busyLabel).toBe(copy.booking);
  });

  it('shows no busy line on the category step, whose own button says it is loading, nor when idle', () => {
    expect(bookingView('HOST', api('category', {}, { busy: true }), copy, []).busyLabel).toBeNull();
    expect(bookingView('HOST', api('details'), copy, []).busyLabel).toBeNull();
  });
});

describe('bookingView account note', () => {
  it('notes the existing account only when the visitor asked to create one', () => {
    expect(bookingView('HOST', api('email', { hasAccount: true, details: { ...DETAILS, create_account: true } }), copy, []).hasAccountNote).toBe(true);
    expect(bookingView('HOST', api('email', { hasAccount: true, details: DETAILS }), copy, []).hasAccountNote).toBe(false);
    expect(bookingView('HOST', api('email', { hasAccount: true, details: null }), copy, []).hasAccountNote).toBe(false);
    expect(bookingView('HOST', api('email', { hasAccount: false, details: { ...DETAILS, create_account: true } }), copy, []).hasAccountNote).toBe(false);
  });
});
