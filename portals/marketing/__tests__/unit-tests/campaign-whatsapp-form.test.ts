import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import {
  blankWhatsappCampaign,
  copyOfWhatsappCampaign,
  fromWhatsappCampaign,
  toDraftInput,
  typedFields,
  type WhatsappCampaignValues,
} from '../../src/pages/campaigns/whatsapp/whatsapp-campaign-form';
import type { MessageRules } from '../../src/pages/campaigns/whatsapp/message/useAisensy';
import { makeWhatsappSource } from '../mocks/whatsapp-campaigns.mock';

// How the form's values come from a stored campaign and go back to the server.
// What they are held to on the way is in whatsapp-campaign.form.cy.tsx.

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

/** AiSensy has said whose a button is, or (null) has not; by default the first is one of ours. */
const rules = (isOurs: (index: number) => boolean | null = (index) => index === 0): MessageRules => ({
  known: null,
  campaignProblem: () => null,
  isOurs: (_name, index) => isOurs(index),
});

const values: WhatsappCampaignValues = {
  ...blankWhatsappCampaign(),
  name: 'Diwali offer',
  audience: { kind: 'ALL_USERS', list_id: '', exclude_list_ids: [] },
  wa_campaign_name: 'diwali_offer',
  template_params: [{ value: 'Hi {{first_name}}' }],
  buttons: [
    { index: 0, value: '', url: 'https://duncit.com/book' },
    { index: 1, value: 'pune', url: '' },
  ],
};

describe('what a draft is held to', () => {
  it('is whatever is typed of it, and never what is not', () => {
    expect(typedFields(blankWhatsappCampaign())).toEqual(['repeat_every_days']);
    expect(
      typedFields({
        ...values,
        template_params: [{ value: '' }, { value: 'Hi' }],
        buttons: [
          { index: 0, value: ' ', url: 'https://duncit.com' },
          { index: 1, value: 'pune', url: '' },
        ],
        media_url: 'https://cdn.test/a.jpg',
      }),
    ).toEqual(['template_params.1.value', 'buttons.0.url', 'buttons.1.value', 'media_url', 'repeat_every_days']);
  });
});

describe('a stored campaign', () => {
  const written = makeWhatsappSource(
    {},
    {
      template_params: ['{{first_name}}', 'tonight'],
      media: { url: 'https://cdn.test/a.jpg', filename: 'a.jpg' },
      buttons: [{ index: 0, value: '', url: 'https://duncit.com/book' }],
      repeat_every_days: 7,
      include_unnamed: true,
      ignore_quiet: true,
      audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] },
    },
  );

  it('opens as it was written', () => {
    expect(fromWhatsappCampaign(t, written)).toMatchObject({
      name: 'Diwali offer',
      description: 'Early booking',
      audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] },
      wa_campaign_name: 'diwali_offer',
      template_params: [{ value: '{{first_name}}' }, { value: 'tonight' }],
      buttons: [{ index: 0, value: '', url: 'https://duncit.com/book' }],
      media_url: 'https://cdn.test/a.jpg',
      media_filename: 'a.jpg',
      repeat_every_days: '7',
      include_unnamed: true,
      ignore_quiet: true,
      when: 'NOW',
    });
  });

  it('with nothing of it written yet starts where a new one does', () => {
    expect(fromWhatsappCampaign(t, makeWhatsappSource({}, null))).toEqual({ ...blankWhatsappCampaign(), name: 'Diwali offer', description: 'Early booking' });
    expect(fromWhatsappCampaign(t, makeWhatsappSource({}, { media: null, repeat_every_days: 0 }))).toMatchObject({ media_url: '', media_filename: '', repeat_every_days: '' });
  });

  it('keeps the time it was booked for', () => {
    expect(fromWhatsappCampaign(t, makeWhatsappSource({ scheduled_at: '2030-12-12T04:30:00.000Z' }))).toMatchObject({ when: 'LATER', at: '2030-12-12T04:30:00.000Z' });
  });

  it('keeps the people or the numbers it was saved for, and nothing the server would refuse of them', () => {
    const audience = (kind: 'PEOPLE' | 'NUMBERS') => ({ kind, list_id: null, exclude_list_ids: ['l2'] });
    const numbers = [{ __typename: 'CampaignContact', name: 'Ravi', extension: '91', number: '9876500001' }];
    expect(fromWhatsappCampaign(t, makeWhatsappSource({}, { audience: audience('PEOPLE'), people: ['u1', 'u2'] })).audience).toEqual({
      kind: 'PEOPLE',
      list_id: '',
      exclude_list_ids: ['l2'],
      people: ['u1', 'u2'],
      numbers: [],
    });
    expect(fromWhatsappCampaign(t, makeWhatsappSource({}, { audience: audience('NUMBERS'), numbers })).audience).toEqual({
      kind: 'NUMBERS',
      list_id: '',
      exclude_list_ids: ['l2'],
      people: [],
      numbers: [{ name: 'Ravi', extension: '91', number: '9876500001' }],
    });
  });

  it('copied is named so and booked for nothing, and says the same', () => {
    expect(copyOfWhatsappCampaign(t, { ...written, campaign: { ...written.campaign, scheduled_at: '2030-12-12T04:30:00.000Z' } })).toMatchObject({
      name: 'Copy of Diwali offer',
      when: 'NOW',
      at: '',
      ignore_quiet: true,
      wa_campaign_name: 'diwali_offer',
      repeat_every_days: '7',
      include_unnamed: true,
    });
  });
});

describe('what is sent to the server', () => {
  it('is a draft, trimmed, over the campaign it changes', () => {
    const typed = { ...values, name: ' Diwali offer ', description: ' x ', template_params: [{ value: ' Hi ' }], media_url: ' https://cdn.test/a.jpg ', media_filename: ' a.jpg ' };
    expect(toDraftInput(typed, 'c1', rules())).toEqual({
      id: 'c1',
      name: 'Diwali offer',
      description: 'x',
      audience: { kind: 'ALL_USERS', exclude_list_ids: [] },
      wa_campaign_name: 'diwali_offer',
      template_params: ['Hi'],
      media: { url: 'https://cdn.test/a.jpg', filename: 'a.jpg' },
      buttons: [
        { index: 0, value: '', url: 'https://duncit.com/book' },
        { index: 1, value: 'pune', url: '' },
      ],
      repeat_every_days: 0,
      include_unnamed: false,
      ignore_quiet: false,
      schedule: { when: 'DRAFT' },
    });
    expect(toDraftInput({ ...values, include_unnamed: true }, undefined, rules())).toMatchObject({ include_unnamed: true });
    expect(toDraftInput(values, undefined, rules())).not.toHaveProperty('id');
    expect(toDraftInput(values, undefined, rules())).toMatchObject({ media: null });
  });

  it('carries the box of a button that counts, and both while nobody can say which does', () => {
    const buttons = [{ index: 0, value: ' typed ', url: ' https://duncit.com ' }];
    const sent = (ours: boolean | null) => toDraftInput({ ...values, buttons }, undefined, rules(() => ours))?.buttons;
    expect(sent(true)).toEqual([{ index: 0, value: '', url: 'https://duncit.com' }]);
    expect(sent(false)).toEqual([{ index: 0, value: 'typed', url: '' }]);
    expect(sent(null)).toEqual([{ index: 0, value: 'typed', url: 'https://duncit.com' }]);
  });

  it('repeats for a saved list alone', () => {
    const repeat = (kind: 'LIST' | 'ALL_USERS') => toDraftInput({ ...values, audience: { kind, list_id: 'l1', exclude_list_ids: [] }, repeat_every_days: '7' }, undefined, rules())?.repeat_every_days;
    expect([repeat('LIST'), repeat('ALL_USERS')]).toEqual([7, 0]);
  });

  it('is nothing without an audience, which the server needs even of a draft', () => {
    expect(toDraftInput({ ...values, audience: { kind: '', list_id: '', exclude_list_ids: [] } }, undefined, rules())).toBeNull();
  });
});
