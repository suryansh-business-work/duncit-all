// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initialFlow, type FlowState, type Step } from '@duncit/earn-meeting';
import type { useBookingFlow as UseBookingFlow } from '@duncit/earn-meeting/react';
import { captchaCopy, copy, DETAILS, URL } from '@duncit/earn-meeting/testing';

/**
 * The island draws whatever step the flow is on. These cases feed it a step
 * whose data is missing (a state the flow never produces today) to prove it
 * draws nothing for that step rather than crashing the booking.
 */
const flowHook = vi.hoisted(() => ({ useBookingFlow: vi.fn() }));
vi.mock('@duncit/earn-meeting/react', async (importOriginal) => ({ ...(await importOriginal<object>()), ...flowHook }));

const { default: MeetingBooking } = await import('../MeetingBooking');

type FlowApi = ReturnType<typeof UseBookingFlow>;

const state = (step: Step, flow: Partial<FlowState> = {}, booking: FlowApi['booking'] = null): FlowApi => ({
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

const renderAt = (s: FlowApi) => {
  flowHook.useBookingFlow.mockReturnValue(s);
  render(<MeetingBooking kind="HOST" graphqlUrl={URL} mainSiteUrl="https://duncit.test" appUrl="https://app.test" homeUrl="/" copy={copy} captchaCopy={captchaCopy} />);
};

beforeEach(() => flowHook.useBookingFlow.mockReset());

describe('MeetingBooking while a booking is being sent', () => {
  it('says the booking is on its way under the step it was sent from', () => {
    renderAt({ ...state('details', { details: DETAILS, emailToken: 'email-proof' }), busy: true });
    expect(screen.getByRole('status')).toHaveTextContent(copy.booking);
    expect(screen.getByRole('heading', { name: copy.detailsHeading })).toBeInTheDocument();
  });
});

describe('MeetingBooking with a step whose data is missing', () => {
  it.each(['survey', 'email', 'whatsapp'] as const)('draws no %s step without what it needs, keeping the progress bar', (step) => {
    renderAt(state(step));
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByText(copy.stepCategory)).toBeInTheDocument();
  });

  it('draws no confirmation for a finished flow that has no booking or no details', () => {
    renderAt(state('done', { details: null }, { booked_as: 'GUEST', meeting: { id: 'm1', request_no: null, requested_at: null } }));
    expect(screen.queryByRole('heading', { name: copy.doneHeading })).not.toBeInTheDocument();
  });
});
