// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leadForm } from '../../src/experience/parts/form';
import { checkAnswers, clean, fieldsOf, isRequired } from '../../src/experience/parts/fields';
import { utmFrom } from '../../src/experience/parts/lead';
import type { WxValues } from '../../src/experience/types';
import { $, $$, allowAnalytics, closeBrowser, copy, openBrowser, settle, settings, stage, word } from './helpers';

const FORM: WxValues = {
  heading: 'Host with us',
  lead_type: 'HOST_LEAD',
  form_fields: ['EMAIL', 'PHONE', 'CITY', 'INSTAGRAM', 'MESSAGE'],
  form_submit_label: 'Call me back',
  form_consent: 'Duncit may contact me about this.',
  form_success_heading: 'Thank you',
  form_success_body: 'We will call you.',
};

/** Answers the form takes. */
const ASHA = { name: 'Asha', email: 'asha@duncit.com', phone: '9876543210', city: 'Lucknow' };

/** The captcha's own code, and the form's, answered by one API. */
const CHALLENGE = { data: { captchaChallenge: { token: 'cap-1', image: 'data:image/svg+xml,x', expires_in: 120 } } };
let answer: unknown;
let fetchMock: ReturnType<typeof vi.fn>;

const bodyOf = (call: unknown[]) => JSON.parse((call[1] as { body: string }).body);
const leads = () => fetchMock.mock.calls.filter((call) => bodyOf(call).query.includes('submitWebsiteCampaignLead'));
const challenges = () => fetchMock.mock.calls.filter((call) => bodyOf(call).query.includes('captchaChallenge'));

function open(values: WxValues = FORM, over: { preview?: boolean } = {}) {
  const made = stage(values, { entity_id: 'campaign-9', type: 'LEAD_FORM' });
  made.stage.preview = over.preview ?? false;
  made.stage.variant = 'B';
  const form = leadForm(made.stage);
  document.body.append(form);
  return { ...made, form };
}

const field = (name: string) => $<HTMLInputElement>(`form [name="${name}"]`);
const error = (name: string) => document.getElementById(field(name).getAttribute('aria-describedby') ?? '')?.textContent;
const submitButton = () => $<HTMLButtonElement>('form button[type="submit"]');
const failure = () => submitButton().previousElementSibling?.textContent;

function fill(values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) field(name).value = value;
  field('consent').checked = true;
  field('captcha_answer').value = 'K7P2';
}

const send = async () => {
  $('form').dispatchEvent(new Event('submit', { cancelable: true }));
  await settle();
};

beforeEach(() => {
  openBrowser();
  document.body.innerHTML = '';
  answer = { data: { submitWebsiteCampaignLead: { ok: true, message: 'Saved' } } };
  fetchMock = vi.fn((_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body).query.includes('captchaChallenge') ? CHALLENGE : answer;
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  closeBrowser();
  globalThis.history.replaceState(null, '', '/');
});

describe('what a form asks', () => {
  it('always asks the name, then what the campaign chose, in one order', () => {
    expect(fieldsOf({ form_fields: ['MESSAGE', 'EMAIL'] }).map((one) => one.name)).toEqual(['name', 'email', 'message']);
    expect(fieldsOf({}).map((one) => one.name)).toEqual(['name']);
  });

  it('must have an answer to everything but the organisation, the handle and the message', () => {
    expect((['name', 'email', 'phone', 'city', 'address'] as const).every(isRequired)).toBe(true);
    expect((['organisation', 'instagram', 'message'] as const).some(isRequired)).toBe(false);
  });

  it('sends a phone number as its digits and a handle without its @', () => {
    expect(clean('phone', ' +91 98765-43210 ')).toBe('+919876543210');
    expect(clean('phone', '(98765) 43210')).toBe('9876543210');
    expect(clean('phone', '  ')).toBe('');
    expect(clean('instagram', '@duncit.events')).toBe('duncit.events');
    expect(clean('instagram', 'duncit')).toBe('duncit');
    expect(clean('name', ' Asha ')).toBe('Asha');
  });

  it.each([
    [{ name: 'A' }, { name: 'formNameRequired' }],
    [{ name: '' }, { name: 'formNameRequired' }],
    [{ email: 'nope' }, { email: 'formEmailInvalid' }],
    [{ phone: '12' }, { phone: 'formPhoneInvalid' }],
    [{ phone: '1234567' }, { phone: 'formPhoneInvalid' }],
    [{ phone: '12345678' }, {}],
    [{ phone: '1234567890123456' }, { phone: 'formPhoneInvalid' }],
    [{ instagram: 'two words' }, { instagram: 'formInstagramInvalid' }],
    [{ email: '', city: '' }, { email: 'formRequired', city: 'formRequired' }],
    [{ instagram: 'duncit.events', message: '' }, {}],
  ])('holds %j to its rules', (answers, errors) => {
    expect(checkAnswers(FORM, { name: 'Asha', email: 'asha@duncit.com', phone: '+919876543210', city: 'Lucknow', ...answers })).toEqual(errors);
  });

  it('asks for what a venue lead needs', () => {
    expect(checkAnswers({ lead_type: 'VENUE_LEAD', form_fields: ['PHONE', 'CITY', 'ADDRESS'] }, { name: 'Asha' })).toEqual({
      phone: 'formRequired',
      city: 'formRequired',
      address: 'formRequired',
    });
  });

  it('reads the tags the visitor arrived with', () => {
    expect(utmFrom('?utm_source=ig&utm_campaign=diwali&utm_medium=&x=1')).toEqual({ utm_source: 'ig', utm_campaign: 'diwali' });
    expect(utmFrom('')).toEqual({});
  });
});

describe('the form', () => {
  it('labels every field, says which are optional, and never ticks the consent itself', () => {
    open();
    for (const control of $$('form .wx-field [name]')) expect(document.querySelector(`label[for="${control.id}"]`), control.id).not.toBeNull();
    expect($('label[for$="-message"]').textContent).toBe(`${word('form.message')} ${word('form.optional')}`);
    expect($('label[for$="-city"]').textContent).toBe(word('form.city'));
    expect($('label[for$="-name"]').textContent).toBe(word('form.name'));
    expect(field('consent').checked).toBe(false);
    expect([field('email').type, field('phone').type, field('phone').getAttribute('autocomplete'), $('form [name="message"]').tagName]).toEqual(['email', 'tel', 'tel', 'TEXTAREA']);
    expect(submitButton().textContent).toBe('Call me back');
  });

  it('shows what is wrong beside each field, moves to the first, and sends nothing', async () => {
    open();
    field('email').value = 'nope';
    await send();
    expect(error('name')).toBe(copy.formNameRequired);
    expect(error('email')).toBe(copy.formEmailInvalid);
    expect(error('consent')).toBe(copy.formConsentRequired);
    expect(field('name').getAttribute('aria-invalid')).toBe('true');
    expect(error('city')).toBe(copy.formRequired);
    expect(field('instagram').getAttribute('aria-invalid')).toBe('false');
    expect(document.activeElement).toBe(field('name'));
    expect(leads()).toHaveLength(0);
  });

  it('sends what was answered, where it came from and the human check, then thanks in its own place', async () => {
    globalThis.history.replaceState(null, '', '/?utm_source=instagram&utm_medium=social&utm_campaign=diwali');
    allowAnalytics();
    const { form, convert, stage: made } = open();
    await settle();
    fill({ name: ' Asha Rao ', email: 'asha@duncit.com', phone: '+91 98765 43210', city: 'Lucknow', instagram: '@asha' });
    const done = send();
    expect([submitButton().disabled, submitButton().textContent]).toEqual([true, copy.formSending]);
    await done;

    const [url, init] = leads()[0];
    expect(url).toBe('https://api.test/graphql');
    expect((init as RequestInit).headers).toEqual({
      'Content-Type': 'application/json',
      'x-consent': 'analytics',
      'x-duncit-surface': 'WEBSITE',
      'x-duncit-app': settings.app,
    });
    expect(bodyOf(leads()[0]).variables.input).toEqual({
      campaign_id: 'campaign-9',
      component_id: made.item.component_id,
      variant: 'B',
      site: 'MAIN',
      path: '/',
      device: 'DESKTOP',
      name: 'Asha Rao',
      email: 'asha@duncit.com',
      phone: '+919876543210',
      city: 'Lucknow',
      instagram: 'asha',
      consent: true,
      utm_source: 'instagram',
      utm_medium: 'social',
      utm_campaign: 'diwali',
      captcha_token: 'cap-1',
      captcha_answer: 'K7P2',
    });
    expect(form.textContent).toBe('Thank youWe will call you.');
    expect(document.activeElement?.getAttribute('role')).toBe('status');
    expect(convert).toHaveBeenCalledTimes(1);
  });

  it('thanks in one line when that is all it has', async () => {
    const { form } = open({ ...FORM, form_success_body: '' });
    fill(ASHA);
    await send();
    expect(form.textContent).toBe('Thank you');
  });

  it('sends once, however often it is pressed', async () => {
    open();
    fill(ASHA);
    $('form').dispatchEvent(new Event('submit', { cancelable: true }));
    $('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(leads()).toHaveLength(1);
  });

  it.each([
    [{ errors: [{ message: 'Check the form', extensions: { code: 'BAD_USER_INPUT', issues: [{ path: 'phone', message: 'This phone number is not one we can call.' }] } }] }, 'This phone number is not one we can call.'],
    [{ errors: [{ message: 'Too many tries', extensions: { code: 'RATE_LIMITED' } }] }, 'Too many tries'],
    [{ errors: [{}] }, copy.formFailed],
    [{ data: { submitWebsiteCampaignLead: { ok: false, message: 'The campaign has ended.' } } }, 'The campaign has ended.'],
    [{ data: { submitWebsiteCampaignLead: { ok: false, message: '' } } }, copy.formFailed],
    [{ data: null }, copy.formFailed],
  ])('says why it was not taken and can be sent again: %j', async (refusal, message) => {
    const { convert } = open();
    fill(ASHA);
    await settle();
    const before = challenges().length;
    answer = refusal;
    await send();
    expect(failure()).toBe(message);
    expect([submitButton().disabled, submitButton().textContent]).toEqual([false, 'Call me back']);
    expect(field('name').value).toBe('Asha');
    expect(convert).not.toHaveBeenCalled();
    // The code was spent, so a new one was asked for.
    expect(challenges()).toHaveLength(before + 1);

    answer = { data: { submitWebsiteCampaignLead: { ok: true, message: '' } } };
    field('captcha_answer').value = 'NEW1';
    await send();
    expect(convert).toHaveBeenCalledTimes(1);
  });

  it('lets the human check explain itself when it was the reason', async () => {
    open();
    fill(ASHA);
    answer = { errors: [{ message: 'wrong', extensions: { code: 'CAPTCHA_WRONG' } }] };
    await send();
    expect(failure()).toBe('');
    expect($('[data-captcha-error]').textContent).toBe(copy.captcha.wrong);
  });

  it('says so when the network is down', async () => {
    open();
    fill(ASHA);
    fetchMock.mockRejectedValue(new Error('offline'));
    await send();
    expect(failure()).toBe(copy.formFailed);
  });

  it('shows the thank-you in a preview and sends nothing', async () => {
    const { form } = open(FORM, { preview: true });
    fill(ASHA);
    await send();
    expect(form.textContent).toContain('Thank you');
    expect(leads()).toHaveLength(0);
  });

  it('counts the visitor starting to fill it in, once', () => {
    const { interact } = open();
    field('name').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    field('email').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(interact).toHaveBeenCalledTimes(1);
  });

  it('lets go of the human check with the component', async () => {
    const { bag } = open();
    await settle();
    bag.dispose();
    $('[data-captcha-refresh]').click();
    expect(challenges()).toHaveLength(1);
  });
});
