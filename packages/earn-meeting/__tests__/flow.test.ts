import { describe, expect, it } from 'vitest';
import { bookingInput, initialFlow, needsWhatsApp, previousStep, progressIndex, progressSteps, usesCategory, type FlowState } from '../src/flow';
import { DETAILS, SURVEY } from '../src/testing';

const withDetails = (patch: Partial<FlowState> = {}, details: Partial<typeof DETAILS> = {}): FlowState => ({
  ...initialFlow(),
  details: { ...DETAILS, ...details },
  ...patch,
});

describe('which steps a visitor walks', () => {
  it('asks every role but the freelancer for a category', () => {
    expect(['HOST', 'VENUE', 'ECOMM', 'CLUB_ADMIN'].every((kind) => usesCategory(kind as 'HOST'))).toBe(true);
    expect(usesCategory('FREELANCER')).toBe(false);
  });

  it('asks for WhatsApp only when an account is being created for an email that has none', () => {
    expect(needsWhatsApp(initialFlow())).toBe(false);
    expect(needsWhatsApp(withDetails())).toBe(false);
    expect(needsWhatsApp(withDetails({}, { create_account: true }))).toBe(true);
    expect(needsWhatsApp(withDetails({ hasAccount: true }, { create_account: true }))).toBe(false);
  });

  it('counts the survey only when there is one, and verification as one step', () => {
    expect(progressSteps('HOST', initialFlow())).toEqual(['category', 'slot', 'details', 'email']);
    expect(progressSteps('HOST', { ...initialFlow(), survey: SURVEY })).toEqual(['category', 'survey', 'slot', 'details', 'email']);
    expect(progressSteps('FREELANCER', { ...initialFlow(), survey: SURVEY })).toEqual(['survey', 'slot', 'details', 'email']);
  });

  it('places the WhatsApp code on the verification step', () => {
    const steps = progressSteps('HOST', initialFlow());
    expect(progressIndex(steps, 'slot')).toBe(1);
    expect(progressIndex(steps, 'whatsapp')).toBe(3);
  });

  it('goes back one counted step, from WhatsApp to email, and nowhere from the first', () => {
    const state = { ...initialFlow(), survey: SURVEY };
    expect(previousStep('HOST', state, 'slot')).toBe('survey');
    expect(previousStep('HOST', state, 'whatsapp')).toBe('email');
    expect(previousStep('HOST', state, 'category')).toBeNull();
    expect(previousStep('FREELANCER', state, 'survey')).toBeNull();
    expect(previousStep('HOST', state, 'done')).toBeNull();
  });
});

describe('bookingInput', () => {
  it('sends a guest booking with the scope, the survey answers (no section rows) and no WhatsApp proof', () => {
    const state = withDetails(
      {
        scope: { super_category_id: 's1', category_id: 'c1', sub_category_id: '' },
        survey: SURVEY,
        answers: { q1: { value: 'Yes', values: [] }, q2: { value: '', values: ['Sat'] }, q4: { value: 'Clay nights', values: [] } },
        slot: '2030-01-07T06:00:00.000Z',
        emailToken: 'email-proof',
        whatsappToken: 'stale',
      },
      { notes: '  Evenings only  ' },
    );

    expect(bookingInput('HOST', state, { ...DETAILS, notes: '  Evenings only  ' })).toEqual({
      kind: 'HOST',
      email_token: 'email-proof',
      name: 'Asha Rao',
      phone_extension: '+91',
      phone_number: '9876543210',
      requested_at: '2030-01-07T06:00:00.000Z',
      notes: 'Evenings only',
      super_category_id: 's1',
      category_id: 'c1',
      sub_category_id: null,
      survey_id: 'sv1',
      answers: [
        { qid: 'q1', value: 'Yes' },
        { qid: 'q2', values: ['Sat'] },
        { qid: 'q3', value: '' },
        { qid: 'q4', value: 'Clay nights' },
      ],
      create_account: false,
      whatsapp_token: null,
      age_confirmed: false,
      accepted_policy_ids: [],
      marketing_opt_in: false,
    });
  });

  it('creates the account with the WhatsApp proof when the email has none yet', () => {
    const details = { ...DETAILS, create_account: true, age_confirmed: true, accepted_policy_ids: ['p1'] };
    const input = bookingInput('FREELANCER', withDetails({ whatsappToken: 'wa-proof' }, details), details);

    expect(input).toMatchObject({ create_account: true, whatsapp_token: 'wa-proof', survey_id: null, answers: null, notes: null, super_category_id: null });
    expect(input.accepted_policy_ids).toEqual(['p1']);
  });

  it('books under the existing account instead of creating a second one', () => {
    const details = { ...DETAILS, create_account: true };
    expect(bookingInput('VENUE', withDetails({ hasAccount: true, whatsappToken: 'wa' }, details), details)).toMatchObject({
      create_account: false,
      whatsapp_token: null,
    });
  });
});
