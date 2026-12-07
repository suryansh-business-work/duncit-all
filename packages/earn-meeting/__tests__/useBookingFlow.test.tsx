// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_SCOPE } from '../src/flow';
import { useBookingFlow } from '../src/react/useBookingFlow';
import { copy, DETAILS, mockApi, ok, refused, SURVEY, URL } from '../src/testing';

const BOOKED = { bookEarnMeeting: { booked_as: 'GUEST', meeting: { id: 'm1', request_no: 'DUN-HOST-1', requested_at: '2030-01-07T06:00:00.000Z' } } };
const SCOPE = { super_category_id: 's1', category_id: 'c1', sub_category_id: '' };
const SLOT = '2030-01-07T06:00:00.000Z';

afterEach(() => vi.unstubAllGlobals());

const hostFlow = () => renderHook(() => useBookingFlow(URL, 'HOST', copy));

/** A host who has picked a category with no survey, a slot and their details, and is now at the email step. */
async function atEmailStep(details = DETAILS) {
  const hook = hostFlow();
  act(() => hook.result.current.onCategory(SCOPE));
  await waitFor(() => expect(hook.result.current.step).toBe('slot'));
  act(() => hook.result.current.onSlot(SLOT));
  act(() => hook.result.current.onDetails(details));
  return hook;
}

describe('the category and survey steps', () => {
  it('opens on the category for a host, and moves to the survey the apps would ask', async () => {
    const api = mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: SURVEY }) });
    const { result } = hostFlow();
    expect(result.current).toMatchObject({ step: 'category', busy: false });

    act(() => result.current.onCategory(SCOPE));
    expect(result.current.busy).toBe(true);
    await waitFor(() => expect(result.current.step).toBe('survey'));

    expect(result.current.flow).toMatchObject({ scope: SCOPE, survey: SURVEY });
    expect(api.calls[0].variables).toEqual({ kind: 'HOST', super_category_id: 's1', category_id: 'c1', sub_category_id: null });
    act(() => result.current.onSurveyDone());
    expect(result.current.step).toBe('slot');
  });

  it('keeps the answers when the same survey comes back, and clears them for a different one', async () => {
    let survey = SURVEY;
    mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: survey }) });
    const { result } = hostFlow();
    act(() => result.current.onCategory(SCOPE));
    await waitFor(() => expect(result.current.step).toBe('survey'));

    act(() => result.current.onAnswers({ q1: { value: 'Yes', values: [] } }));
    act(() => result.current.onCategory(SCOPE));
    await waitFor(() => expect(result.current.busy).toBe(false));
    expect(result.current.flow.answers).toEqual({ q1: { value: 'Yes', values: [] } });

    survey = { ...SURVEY, id: 'sv2' };
    act(() => result.current.onCategory(SCOPE));
    await waitFor(() => expect(result.current.flow.survey?.id).toBe('sv2'));
    expect(result.current.flow.answers).toEqual({});
  });

  it('goes straight to the slot when no survey is set for the choice', async () => {
    mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: null }) });
    const { result } = hostFlow();
    act(() => result.current.onCategory(SCOPE));
    await waitFor(() => expect(result.current.step).toBe('slot'));
    expect(result.current.flow.survey).toBeNull();
  });

  it('stays on the category with the reason when the survey cannot be read', async () => {
    mockApi({ EarnRoleSurvey: () => refused('Survey service is down') });
    const { result } = hostFlow();
    act(() => result.current.onCategory(SCOPE));
    await waitFor(() => expect(result.current.notice).toBe('Survey service is down'));
    expect(result.current).toMatchObject({ step: 'category', busy: false });
  });

  it("looks a freelancer's survey up by kind alone as soon as it opens", async () => {
    const api = mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: SURVEY }) });
    const { result } = renderHook(() => useBookingFlow(URL, 'FREELANCER', copy));
    expect(result.current).toMatchObject({ step: 'slot', busy: true });

    await waitFor(() => expect(result.current.step).toBe('survey'));
    expect(api.calls[0].variables).toEqual({ kind: 'FREELANCER', ...{ super_category_id: null, category_id: null, sub_category_id: null } });
    expect(result.current.flow.scope).toEqual(EMPTY_SCOPE);
  });
});

describe('details, proofs and the booking', () => {
  it('asks a new email to be proved, then books a guest', async () => {
    const api = mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: null }), BookEarnMeeting: () => ok(BOOKED) });
    const { result } = await atEmailStep();
    expect(result.current.step).toBe('email');

    act(() => result.current.onEmailVerified({ token: 'email-proof', has_account: false }));
    await waitFor(() => expect(result.current.step).toBe('done'));
    expect(result.current.booking).toEqual(BOOKED.bookEarnMeeting);
    expect(api.calls[1].variables.input).toMatchObject({ email_token: 'email-proof', requested_at: SLOT, create_account: false });
  });

  it('asks for WhatsApp too when the visitor creates an account, then books with both proofs', async () => {
    const api = mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: null }), BookEarnMeeting: () => ok(BOOKED) });
    const { result } = await atEmailStep({ ...DETAILS, create_account: true, age_confirmed: true });

    act(() => result.current.onEmailVerified({ token: 'email-proof', has_account: false }));
    expect(result.current.step).toBe('whatsapp');
    act(() => result.current.onWhatsAppVerified('wa-proof'));
    await waitFor(() => expect(result.current.step).toBe('done'));
    expect(api.calls[1].variables.input).toMatchObject({ create_account: true, whatsapp_token: 'wa-proof' });
  });

  it('skips WhatsApp when the email already has an account, and books under it', async () => {
    const api = mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: null }), BookEarnMeeting: () => ok(BOOKED) });
    const { result } = await atEmailStep({ ...DETAILS, create_account: true });

    act(() => result.current.onEmailVerified({ token: 'email-proof', has_account: true }));
    await waitFor(() => expect(result.current.step).toBe('done'));
    expect(result.current.flow.hasAccount).toBe(true);
    expect(api.calls[1].variables.input).toMatchObject({ create_account: false, whatsapp_token: null });
  });

  it('sends the visitor back to the slot, proofs kept, when the slot was taken meanwhile; a new slot rebooks at once', async () => {
    let taken = true;
    const api = mockApi({
      EarnRoleSurvey: () => ok({ activeSurveyFor: null }),
      BookEarnMeeting: () => (taken ? refused('That slot was just booked', 'CONFLICT') : ok(BOOKED)),
    });
    const { result } = await atEmailStep();
    act(() => result.current.onEmailVerified({ token: 'email-proof', has_account: false }));
    await waitFor(() => expect(result.current.step).toBe('slot'));
    expect(result.current.notice).toBe('That slot was just booked');
    expect(result.current.flow.emailToken).toBe('email-proof');

    taken = false;
    act(() => result.current.onSlot('2030-01-08T09:00:00.000Z'));
    await waitFor(() => expect(result.current.step).toBe('done'));
    expect(api.calls.at(-1)?.variables.input).toMatchObject({ requested_at: '2030-01-08T09:00:00.000Z', email_token: 'email-proof' });
  });

  it('sends the visitor back to their details, proof kept, when the email or number cannot book this call', async () => {
    mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: null }), BookEarnMeeting: () => refused('You are already onboarded.', 'CONFLICT', 'email') });
    const { result } = await atEmailStep();
    act(() => result.current.onEmailVerified({ token: 'email-proof', has_account: false }));
    await waitFor(() => expect(result.current.step).toBe('details'));
    expect(result.current.notice).toBe('You are already onboarded.');
    expect(result.current.flow.emailToken).toBe('email-proof');

    // Their next Continue starts clean: the old reason does not linger on the next step.
    act(() => result.current.onDetails({ ...DETAILS, email: 'new@example.com' }));
    expect(result.current).toMatchObject({ step: 'email', notice: null });
  });

  it('keeps the visitor where they are with the reason for any other refusal', async () => {
    mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: null }), BookEarnMeeting: () => refused('Too many bookings', 'RATE_LIMITED') });
    const { result } = await atEmailStep();
    act(() => result.current.onEmailVerified({ token: 'email-proof', has_account: false }));
    await waitFor(() => expect(result.current.notice).toBe('Too many bookings'));
    expect(result.current).toMatchObject({ step: 'email', busy: false, booking: null });
  });

  it('keeps the email proof when the visitor edits other details, and books straight away', async () => {
    let calls = 0;
    mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: null }), BookEarnMeeting: () => (++calls === 1 ? refused('Try later') : ok(BOOKED)) });
    const { result } = await atEmailStep();
    act(() => result.current.onEmailVerified({ token: 'email-proof', has_account: false }));
    await waitFor(() => expect(result.current.notice).toBe('Try later'));

    act(() => result.current.goTo('details'));
    expect(result.current.notice).toBeNull();
    act(() => result.current.onDetails({ ...DETAILS, notes: 'Mornings' }));
    await waitFor(() => expect(result.current.step).toBe('done'));
  });

  it('asks for WhatsApp again when an account is switched on after the email was proved', async () => {
    mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: null }), BookEarnMeeting: () => refused('Try later') });
    const { result } = await atEmailStep();
    act(() => result.current.onEmailVerified({ token: 'email-proof', has_account: false }));
    await waitFor(() => expect(result.current.busy).toBe(false));

    act(() => result.current.onDetails({ ...DETAILS, create_account: true }));
    expect(result.current.step).toBe('whatsapp');
    expect(result.current.flow.emailToken).toBe('email-proof');
  });

  it('asks a changed email to be proved again', async () => {
    mockApi({ EarnRoleSurvey: () => ok({ activeSurveyFor: null }), BookEarnMeeting: () => refused('Try later') });
    const { result } = await atEmailStep();
    act(() => result.current.onEmailVerified({ token: 'email-proof', has_account: false }));
    await waitFor(() => expect(result.current.busy).toBe(false));

    act(() => result.current.onDetails({ ...DETAILS, email: 'new@example.com' }));
    expect(result.current.step).toBe('email');
    expect(result.current.flow.emailToken).toBe('');
  });

  it('books nothing for a proof that arrives before any details', () => {
    const api = mockApi({});
    const { result } = hostFlow();
    act(() => result.current.onEmailVerified({ token: 'email-proof', has_account: false }));
    act(() => result.current.onWhatsAppVerified('wa-proof'));

    expect(api.calls).toEqual([]);
    expect(result.current.step).toBe('category');
  });
});
