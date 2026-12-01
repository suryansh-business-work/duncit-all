import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import type { MessageRules } from '../message/useAisensy';
import { knownVariables } from '../message/variables';
import { blankWhatsappCampaign, takesPage, whatsappCampaignSchema, type WhatsappCampaignValues } from '.';

// What the form is held to. How its values come from a stored campaign and go
// back to the server is in campaign-whatsapp-form.test.ts.

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

/** AiSensy has answered: one campaign that can be sent, whose first button is one of ours. */
const rules = (over: Partial<MessageRules> = {}): MessageRules => ({
  known: knownVariables(['first_name', 'city']),
  campaignProblem: (name) => (name === 'gone' ? 'AiSensy has none by this name' : null),
  isOurs: (_name, index) => index === 0,
  ...over,
});

const valid: WhatsappCampaignValues = {
  ...blankWhatsappCampaign(),
  name: 'Diwali offer',
  audience: { kind: 'ALL_USERS', list_id: '', exclude_list_ids: [] },
  wa_campaign_name: 'diwali_offer',
  template_params: [{ value: 'Hi {{first_name}}' }, { value: 'https://duncit.com/diwali' }],
  buttons: [
    { index: 0, value: '', url: 'https://duncit.com/book' },
    { index: 1, value: 'pune', url: '' },
  ],
};

/** What the form says, by the field it says it under. */
const problems = (over: Partial<WhatsappCampaignValues>, given: MessageRules = rules()): Record<string, string> => {
  const result = whatsappCampaignSchema(t, given).safeParse({ ...valid, ...over });
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
};

describe('whatsappCampaignSchema', () => {
  it('lets a message that can be sent through', () => {
    expect(problems({})).toEqual({});
    expect(problems({ template_params: [], buttons: [] })).toEqual({});
  });

  it('needs an audience, a name and an AiSensy campaign, and says all of it at once', () => {
    expect(problems({ audience: { kind: '', list_id: '', exclude_list_ids: [] }, name: 'ab', wa_campaign_name: '' })).toEqual({
      audience: 'Pick an audience',
      name: 'Use at least 3 characters',
      wa_campaign_name: 'Pick an AiSensy campaign',
    });
  });

  it('keeps an audience saved for people or for numbers', () => {
    expect(problems({ audience: { kind: 'PEOPLE', list_id: '', exclude_list_ids: [], people: ['u1'] } })).toEqual({});
    expect(problems({ audience: { kind: 'NUMBERS', list_id: '', exclude_list_ids: [], numbers: [{ name: 'Ravi', extension: '91', number: '9876500001' }] } })).toEqual({});
  });

  it('says why AiSensy’s campaign cannot be sent', () => {
    expect(problems({ wa_campaign_name: 'gone' })).toEqual({ wa_campaign_name: 'AiSensy has none by this name' });
  });

  it('needs every value filled, with variables there are, within what WhatsApp takes', () => {
    expect(problems({ template_params: [{ value: ' ' }, { value: 'Hi {{frist_name}}' }, { value: 'x'.repeat(1025) }, { value: 'Hi {{first_name}} }}' }] })).toEqual({
      'template_params.0.value': 'Fill this in — WhatsApp renders a blank where it goes',
      'template_params.1.value': '{{frist_name}} is not a variable. Add one with the button at the end of the box.',
      'template_params.2.value': 'Use at most 1024 characters',
      'template_params.3.value': '}} is not a variable. Add one with the button at the end of the box.',
    });
    expect(problems({ template_params: [{ value: 'x'.repeat(1024) }] })).toEqual({});
  });

  it('takes a fallback for a variable there is, and none with braces of its own', () => {
    expect(problems({ template_params: [{ value: 'Hi {{first_name|there}}' }], buttons: [] })).toEqual({});
    expect(problems({ template_params: [{ value: 'Hi {{first_name|a|b}}' }], buttons: [] })).toEqual({
      'template_params.0.value': '{{first_name|a|b}} is not a variable. Add one with the button at the end of the box.',
    });
  });

  it('leaves a variable to the server while nobody has said which there are', () => {
    expect(problems({ template_params: [{ value: '{{anything}}' }] }, rules({ known: null }))).toEqual({});
  });

  it('needs a page for a button of ours and a value for any other', () => {
    expect(
      problems({
        buttons: [
          { index: 0, value: 'not read', url: '' },
          { index: 1, value: '', url: 'https://not.read' },
        ],
      }),
    ).toEqual({
      'buttons.0.url': 'Type the page this button opens',
      'buttons.1.value': 'Fill this in, or the button opens a link with {{n}} still in it',
    });
  });

  it.each(['duncit.com', 'javascript:alert(1)', 'https://', 'http://a b'])('refuses %j as a page', (url) => {
    expect(problems({ buttons: [{ index: 0, value: '', url }] })).toEqual({ 'buttons.0.url': 'Type a full link that starts with https://' });
  });

  it('refuses what is longer than the server keeps', () => {
    const long = `https://duncit.com/${'x'.repeat(2048)}`;
    expect(
      problems({
        media_url: long,
        media_filename: 'x'.repeat(256),
        buttons: [
          { index: 0, value: '', url: long },
          { index: 1, value: 'x'.repeat(2049), url: '' },
        ],
      }),
    ).toEqual({
      media_url: 'Use at most 2048 characters',
      media_filename: 'Use at most 255 characters',
      'buttons.0.url': 'Use at most 2048 characters',
      'buttons.1.value': 'Use at most 2048 characters',
    });
  });

  it('takes either box of a button while nobody can say whose it is', () => {
    const unknown = rules({ isOurs: () => null });
    expect(problems({ buttons: [{ index: 0, value: '', url: 'https://duncit.com/book' }] }, unknown)).toEqual({});
    expect(problems({ buttons: [{ index: 0, value: 'pune', url: '' }] }, unknown)).toEqual({});
    expect(Object.keys(problems({ buttons: [{ index: 0, value: '', url: '' }] }, unknown))).toEqual(['buttons.0.value']);
    expect([takesPage(true, ''), takesPage(false, 'https://x.test'), takesPage(null, 'https://x.test'), takesPage(null, ''), takesPage(null, undefined)]).toEqual([true, false, true, false, false]);
  });

  it('needs the header file the template has, as a public link', () => {
    expect(problems({ media_required: true })).toEqual({ media_url: 'This template sends a header image, video or document — add its public link' });
    expect(problems({ media_required: true, media_url: 'a.jpg' })).toEqual({ media_url: 'Use a full public link that starts with http:// or https://' });
    expect(problems({ media_required: true, media_url: 'https://cdn.test/a.jpg' })).toEqual({});
  });

  it.each(['', '0', '1', '90'])('repeats every %j days to a saved list', (repeat_every_days) => {
    expect(problems({ audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: [] }, repeat_every_days })).toEqual({});
  });

  it.each(['91', '-1', '1.5', 'often'])('does not repeat every %j days, and only a saved list has the box', (repeat_every_days) => {
    expect(problems({ audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: [] }, repeat_every_days })).toEqual({ repeat_every_days: 'Use a whole number of days from 0 to 90.' });
    expect(problems({ repeat_every_days })).toEqual({});
  });

  it('needs a time to come when it is for later', () => {
    expect(problems({ when: 'LATER', at: '' })).toEqual({ at: 'Pick a date and time' });
    expect(problems({ when: 'LATER', at: '2099-01-01T00:00:00.000Z' })).toEqual({});
  });
});
