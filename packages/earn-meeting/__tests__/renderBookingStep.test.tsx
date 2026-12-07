// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fill } from '../src/copy';
import { initialFlow, type FlowState, type Step } from '../src/flow';
import { renderBookingStep, type BookingStepViews, type StepContext } from '../src/react/renderBookingStep';
import type { BookingFlowApi } from '../src/react/useBookingFlow';
import { captchaCopy, copy, DETAILS, SURVEY, URL } from './fixtures';

/** Views that show the props they were handed, so a test reads what the step passed on. */
const VIEWS: BookingStepViews = {
  Frame: ({ heading, text, onBack, backLabel, children }) => (
    <section>
      <h2>{heading}</h2>
      {text ? <p>{text}</p> : null}
      {children}
      {onBack ? <button onClick={onBack}>{backLabel}</button> : null}
    </section>
  ),
  Category: ({ initial, submitting, onContinue }) => (
    <button disabled={submitting} onClick={() => onContinue(initial)}>
      category
    </button>
  ),
  Survey: ({ survey, onContinue, onBack }) => (
    <div>
      <button onClick={onContinue}>{survey.title}</button>
      {onBack ? <button onClick={onBack}>survey back</button> : null}
    </div>
  ),
  Slot: ({ kind, value, notice, onPick }) => <button onClick={() => onPick('picked')}>{`slot ${kind} ${value} ${notice ?? ''}`}</button>,
  Details: ({ initial, notice, onSubmit }) => <button onClick={() => onSubmit(DETAILS)}>{`details ${initial?.email ?? 'empty'} ${notice ?? ''}`}</button>,
  Email: ({ name, email, captchaCopy: words, onVerified }) => <button onClick={() => onVerified({ token: 't', has_account: false })}>{`email ${name} ${email} ${words.required}`}</button>,
  WhatsApp: ({ phoneExtension, phoneNumber, email, onVerified }) => <button onClick={() => onVerified('wa')}>{`whatsapp ${phoneExtension} ${phoneNumber} ${email}`}</button>,
};

function draw(step: Step, flow: Partial<FlowState> = {}, extra: Partial<BookingFlowApi> = {}) {
  const flowApi: BookingFlowApi = {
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
  };
  const back = vi.fn((from: Step) => (from === 'category' ? null : () => flowApi.goTo('category')));
  const ctx: StepContext = { kind: 'HOST', graphqlUrl: URL, copy, captchaCopy, flowApi, back };
  const view = render(<>{renderBookingStep(step, ctx, VIEWS)}</>);
  return { flowApi, back, view };
}

describe('renderBookingStep', () => {
  it('frames the category picker with its heading and no way back, and hands on the choice', () => {
    const { flowApi } = draw('category', {}, { busy: false });
    expect(screen.getByRole('heading', { name: copy.categoryHeading })).toBeInTheDocument();
    expect(screen.getByText(copy.categoryText)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: copy.back })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'category' }));
    expect(flowApi.onCategory).toHaveBeenCalledWith(initialFlow().scope);
  });

  it('holds the category button while the survey is looked up', () => {
    draw('category', {}, { busy: true });
    expect(screen.getByRole('button', { name: 'category' })).toBeDisabled();
  });

  it('draws the survey unframed, with its own way back, and nothing while no survey has arrived', () => {
    const { flowApi, back, view } = draw('survey', { survey: SURVEY });
    fireEvent.click(screen.getByRole('button', { name: SURVEY.title }));
    expect(flowApi.onSurveyDone).toHaveBeenCalled();
    expect(back).toHaveBeenCalledWith('survey');
    fireEvent.click(screen.getByRole('button', { name: 'survey back' }));
    expect(flowApi.goTo).toHaveBeenCalledWith('category');
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    view.unmount();

    expect(draw('survey').view.container).toBeEmptyDOMElement();
  });

  it('frames the slot picker with the notice and the way back, and books the picked time', () => {
    const { flowApi } = draw('slot', { slot: 'earlier' }, { notice: 'Taken' });
    expect(screen.getByRole('heading', { name: copy.slotHeading })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'slot HOST earlier Taken' }));
    expect(flowApi.onSlot).toHaveBeenCalledWith('picked');
    fireEvent.click(screen.getByRole('button', { name: copy.back }));
    expect(flowApi.goTo).toHaveBeenCalledWith('category');
  });

  it('frames the details form with what was typed before', () => {
    const { flowApi } = draw('details', { details: DETAILS });
    expect(screen.getByRole('heading', { name: copy.detailsHeading })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `details ${DETAILS.email}` }));
    expect(flowApi.onDetails).toHaveBeenCalledWith(DETAILS);
  });

  it('frames the email step for the typed address, and nothing without details', () => {
    const { flowApi, view } = draw('email', { details: DETAILS });
    expect(screen.getByRole('heading', { name: copy.emailHeading })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `email ${DETAILS.name} ${DETAILS.email} ${captchaCopy.required}` }));
    expect(flowApi.onEmailVerified).toHaveBeenCalledWith({ token: 't', has_account: false });
    view.unmount();

    expect(draw('email').view.container).toBeEmptyDOMElement();
  });

  it('frames the WhatsApp step naming the number, and nothing without details', () => {
    const { flowApi, view } = draw('whatsapp', { details: DETAILS });
    expect(screen.getByText(fill(copy.whatsappText, { phone: `${DETAILS.phone_extension} ${DETAILS.phone_number}` }))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `whatsapp ${DETAILS.phone_extension} ${DETAILS.phone_number} ${DETAILS.email}` }));
    expect(flowApi.onWhatsAppVerified).toHaveBeenCalledWith('wa');
    view.unmount();

    expect(draw('whatsapp').view.container).toBeEmptyDOMElement();
  });

  it('draws nothing for the finished step, which the booking draws itself', () => {
    const { view } = draw('done', { details: DETAILS });
    expect(view.container).toBeEmptyDOMElement();
  });
});
