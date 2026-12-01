import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { blankPopupCampaign, copyOfPopupCampaign, fromPopupCampaign, popupCampaignSchema, toDraftInput, type PopupCampaignValues } from '.';
import type { PopupSource } from '../../queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const schema = popupCampaignSchema(t);
const PICTURE = 'https://ik.imagekit.io/duncit/diwali.jpg';
const SOON = '2099-01-01T00:00:00.000Z';
const LATER = '2099-02-01T00:00:00.000Z';

const valid: PopupCampaignValues = {
  ...blankPopupCampaign(['WEB']),
  name: 'Diwali popup',
  image_url: PICTURE,
  audience: { kind: 'ALL_USERS', list_id: '', exclude_list_ids: [] },
};

/** What the form says, by the field it says it under. */
const problems = (over: Partial<PopupCampaignValues>): Record<string, string> => {
  const result = schema.safeParse({ ...valid, ...over });
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
};

const source = (over: Partial<PopupSource['campaign']> = {}, app: Partial<NonNullable<PopupSource['app']>> | null = {}): PopupSource => ({
  campaign: { id: 'c1', name: 'Diwali popup', description: '', state: 'DRAFT', scheduled_at: null, ...over },
  app: app && {
    devices: ['IOS'],
    audience: { kind: 'ALL_USERS', list_id: null, exclude_list_ids: [] },
    ends_at: null,
    open_ended: false,
    popup: { image_url: PICTURE, cta_label: 'See pods', cta_url: '/pod-ideas', close_button_enabled: false },
    ...app,
  },
});

describe('popupCampaignSchema', () => {
  it('lets a popup that can be shown through, with or without a button', () => {
    expect(problems({})).toEqual({});
    expect(problems({ cta_label: 'See pods', cta_url: '/pod-ideas' })).toEqual({});
    expect(problems({ cta_label: 'Book', cta_url: 'https://duncit.com/pods' })).toEqual({});
  });

  it.each([
    [{ image_url: '' }, { image_url: 'Add the picture' }],
    [{ image_url: 'data:image/png;base64,AA' }, { image_url: 'Add the picture' }],
    [{ cta_label: 'See pods' }, { cta_url: 'Give the button a link' }],
    [{ cta_url: '/pod-ideas' }, { cta_label: 'Give the button a label' }],
    [{ cta_label: 'Go', cta_url: 'intent://scan' }, { cta_url: 'Use a full https:// link or an in-app path like /earn' }],
    [{ cta_label: 'x'.repeat(61), cta_url: '/earn' }, { cta_label: 'Use at most 60 characters' }],
    [{ cta_label: 'Go', cta_url: `/${'x'.repeat(500)}` }, { cta_url: 'Use at most 500 characters' }],
    [{ devices: [] }, { devices: 'Pick at least one device' }],
  ] as [Partial<PopupCampaignValues>, Record<string, string>][])('refuses %j', (over, said) => {
    expect(problems(over)).toEqual(said);
  });

  it('is shown until a moment that is still to come, and after it starts', () => {
    expect(problems({ end: 'AT', ends_at: '' })).toEqual({ ends_at: 'Pick a date and time' });
    expect(problems({ end: 'AT', ends_at: '2020-01-01T00:00:00.000Z' })).toEqual({ ends_at: 'It has to stop after it starts' });
    expect(problems({ when: 'LATER', at: LATER, end: 'AT', ends_at: SOON })).toEqual({ ends_at: 'It has to stop after it starts' });
    expect(problems({ when: 'LATER', at: SOON, end: 'AT', ends_at: LATER })).toEqual({});
    expect(problems({ end: 'OPEN', ends_at: '' })).toEqual({});
  });

  it('says what is wrong with when it starts beside when it stops', () => {
    expect(problems({ when: 'LATER', at: '', end: 'AT', ends_at: SOON })).toEqual({ at: 'Pick a date and time' });
  });
});

describe('a stored popup', () => {
  it('opens as it was written', () => {
    expect(fromPopupCampaign(t, source())).toMatchObject({
      devices: ['IOS'],
      audience: { kind: 'ALL_USERS', list_id: '', exclude_list_ids: [] },
      image_url: PICTURE,
      cta_label: 'See pods',
      cta_url: '/pod-ideas',
      close_button_enabled: false,
      end: 'DAYS',
      ends_at: '',
    });
  });

  it('keeps when it stops', () => {
    expect(fromPopupCampaign(t, source({}, { ends_at: SOON }))).toMatchObject({ end: 'AT', ends_at: SOON });
    expect(fromPopupCampaign(t, source({}, { open_ended: true }))).toMatchObject({ end: 'OPEN', ends_at: '' });
  });

  it('with nothing kept of it starts where a new one does, under its own name', () => {
    expect(fromPopupCampaign(t, source({}, null))).toEqual({ ...blankPopupCampaign([]), name: 'Diwali popup' });
    expect(fromPopupCampaign(t, source({}, { popup: null }))).toMatchObject({ image_url: '', close_button_enabled: true });
  });

  it('copied is booked for nothing, and stops when a new one would unless it ran until somebody ended it', () => {
    expect(copyOfPopupCampaign(t, source({ scheduled_at: SOON }, { ends_at: LATER }))).toMatchObject({ name: 'Copy of Diwali popup', when: 'NOW', end: 'DAYS', ends_at: '' });
    expect(copyOfPopupCampaign(t, source({}, { open_ended: true }))).toMatchObject({ end: 'OPEN', ends_at: '' });
  });
});

describe('what is sent to the server', () => {
  it('is a draft, trimmed, with nothing of a notification or a status', () => {
    expect(toDraftInput({ ...valid, cta_label: ' See pods ', cta_url: ' /pod-ideas ' }, 'c1')).toEqual({
      id: 'c1',
      channel: 'POPUP',
      name: 'Diwali popup',
      description: '',
      audience: { kind: 'ALL_USERS', exclude_list_ids: [] },
      devices: ['WEB'],
      ignore_quiet: false,
      schedule: { when: 'DRAFT' },
      ends_at: null,
      open_ended: false,
      popup: { image_url: PICTURE, cta_label: 'See pods', cta_url: '/pod-ideas', close_button_enabled: true },
    });
  });

  it('says when it stops, and only what was picked', () => {
    expect(toDraftInput({ ...valid, end: 'AT', ends_at: SOON }, undefined)).toMatchObject({ ends_at: SOON, open_ended: false });
    expect(toDraftInput({ ...valid, end: 'OPEN', ends_at: SOON }, undefined)).toMatchObject({ ends_at: null, open_ended: true });
    expect(toDraftInput({ ...valid, end: 'AT', ends_at: '' }, undefined)).toMatchObject({ ends_at: null, open_ended: false });
  });

  it('is nothing without an audience, which the server needs even of a draft', () => {
    expect(toDraftInput({ ...valid, audience: { kind: '', list_id: '', exclude_list_ids: [] } }, undefined)).toBeNull();
  });
});
