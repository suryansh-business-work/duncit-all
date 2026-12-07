import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initialFlow, type FlowState, type Step } from '@duncit/earn-meeting';
import type { BookingFlowApi } from '@duncit/earn-meeting/react';
import { copy, DETAILS, mockApi, URL } from '@duncit/earn-meeting/testing';

/**
 * The booking draws whatever step the flow is on. These cases feed it states
 * the happy path passes through too quickly to see (a booking in flight) or a
 * step whose data is missing, to prove it draws nothing for that step rather
 * than crashing.
 */
const flowHook = vi.hoisted(() => ({ useBookingFlow: vi.fn() }));
vi.mock('@duncit/earn-meeting/react', async (importOriginal) => ({ ...(await importOriginal<object>()), ...flowHook }));

const { MeetingBooking } = await import('../MeetingBooking');

const state = (step: Step, flow: Partial<FlowState> = {}, booking: BookingFlowApi['booking'] = null): BookingFlowApi => ({
  flow: { ...initialFlow(), ...flow },
  step,
  busy: false,
  notice: null,
  booking,
  goTo: vi.fn(),
  onCategory: vi.fn(),
  onAnswers: vi.fn(),
  onSurveyDone: vi.fn(),
  onSlot: vi.fn(),
  onDetails: vi.fn(),
  onEmailVerified: vi.fn(),
  onWhatsAppVerified: vi.fn(),
});

const renderAt = (s: BookingFlowApi) => {
  flowHook.useBookingFlow.mockReturnValue(s);
  render(<MeetingBooking kind="HOST" graphqlUrl={URL} appUrl="https://app.test" homeUrl="https://earn.test" />);
};

beforeEach(() => {
  flowHook.useBookingFlow.mockReset();
  // The steps drawn read from the API; answer every read with a refusal so nothing leaves the test.
  mockApi({});
});
afterEach(() => vi.unstubAllGlobals());

describe('MeetingBooking while a booking is being sent', () => {
  it('says the booking is on its way under the step it was sent from', () => {
    renderAt({ ...state('details', { details: DETAILS, emailToken: 'email-proof' }), busy: true });
    expect(screen.getByText(copy.booking)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: copy.detailsHeading })).toBeInTheDocument();
  });

  it('keeps the slot picker in view while a re-picked slot is booked with the proofs already in hand', () => {
    renderAt({ ...state('slot', { details: DETAILS, emailToken: 'email-proof' }), busy: true });
    expect(screen.getByText(copy.booking)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: copy.slotHeading })).toBeInTheDocument();
  });
});

describe('MeetingBooking with a step whose data is missing', () => {
  it.each(['survey', 'email', 'whatsapp'] as const)('draws no %s step without what it needs, keeping the progress bar', (step) => {
    renderAt(state(step));
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getAllByRole('progressbar', { hidden: true })).toHaveLength(4);
  });

  it('draws no confirmation for a finished flow that has no booking or no details', () => {
    renderAt(state('done', { details: null }, { booked_as: 'GUEST', meeting: { id: 'm1', request_no: null, requested_at: null } }));
    expect(screen.queryByRole('heading', { name: copy.doneHeading })).not.toBeInTheDocument();
    renderAt(state('done', { details: DETAILS }));
    expect(screen.queryByRole('heading', { name: copy.doneHeading })).not.toBeInTheDocument();
  });
});
