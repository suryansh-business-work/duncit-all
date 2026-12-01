import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { blankStatusCampaign, copyOfStatusCampaign, fromStatusCampaign, statusCampaignSchema, toDraftInput, type StatusCampaignValues } from '.';
import type { StatusSource } from '../../queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const schema = statusCampaignSchema(t);
const VIDEO = 'https://ik.imagekit.io/duncit/diwali.mp4';
const SOON = '2099-01-01T00:00:00.000Z';

const valid: StatusCampaignValues = {
  ...blankStatusCampaign(['ANDROID']),
  name: 'Diwali status',
  media_url: VIDEO,
  media_type: 'VIDEO',
  audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: [] },
};

/** What the form says, by the field it says it under. */
const problems = (over: Partial<StatusCampaignValues>): Record<string, string> => {
  const result = schema.safeParse({ ...valid, ...over });
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
};

const source = (over: Partial<StatusSource['campaign']> = {}, app: Partial<NonNullable<StatusSource['app']>> | null = {}): StatusSource => ({
  campaign: { id: 'c1', name: 'Diwali status', description: '', state: 'DRAFT', scheduled_at: null, ...over },
  app: app && {
    devices: ['WEB', 'IOS'],
    audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: [] },
    ends_at: SOON,
    open_ended: false,
    status: { media_url: VIDEO, media_type: 'VIDEO', caption: 'Happy Diwali', link_url: '' },
    ...app,
  },
});

describe('statusCampaignSchema', () => {
  it('lets a status that can be shown through, with or without words and a link', () => {
    expect(problems({})).toEqual({});
    expect(problems({ caption: 'Happy Diwali', link_url: '/pod-ideas' })).toEqual({});
    expect(problems({ link_url: 'https://duncit.com/pods' })).toEqual({});
  });

  it.each([
    [{ media_url: '' }, { media_url: 'Add an image or a video' }],
    [{ media_url: 'diwali.mp4' }, { media_url: 'The media has to be an uploaded http(s) link' }],
    [{ caption: 'x'.repeat(301) }, { caption: 'Use at most 300 characters' }],
    [{ link_url: 'http://duncit.com' }, { link_url: 'Use an https:// link or an in-app path like /pod-ideas' }],
    [{ link_url: '/pod ideas' }, { link_url: 'Use an https:// link or an in-app path like /pod-ideas' }],
    [{ link_url: `/${'x'.repeat(600)}` }, { link_url: 'Use at most 600 characters' }],
    [{ devices: [] }, { devices: 'Pick at least one device' }],
    [{ when: 'LATER', at: '' }, { at: 'Pick a date and time' }],
    [{ end: 'AT', ends_at: '' }, { ends_at: 'Pick a date and time' }],
  ] as [Partial<StatusCampaignValues>, Record<string, string>][])('refuses %j', (over, said) => {
    expect(problems(over)).toEqual(said);
  });
});

describe('a stored status', () => {
  it('opens as it was written, until it stops', () => {
    expect(fromStatusCampaign(t, source())).toMatchObject({ devices: ['WEB', 'IOS'], media_url: VIDEO, media_type: 'VIDEO', caption: 'Happy Diwali', end: 'AT', ends_at: SOON });
  });

  it('with nothing kept of it starts where a new one does, under its own name', () => {
    expect(fromStatusCampaign(t, source({}, null))).toEqual({ ...blankStatusCampaign([]), name: 'Diwali status' });
    expect(fromStatusCampaign(t, source({}, { status: null }))).toMatchObject({ media_url: '', media_type: 'IMAGE' });
  });

  it('copied is named so, and stops when a new one would', () => {
    expect(copyOfStatusCampaign(t, source())).toMatchObject({ name: 'Copy of Diwali status', end: 'DAYS', ends_at: '', caption: 'Happy Diwali' });
  });
});

describe('what is sent to the server', () => {
  it('is a draft, trimmed, with nothing of a notification or a popup', () => {
    expect(toDraftInput({ ...valid, caption: ' Happy Diwali ', link_url: ' /pod-ideas ', end: 'OPEN' }, undefined)).toEqual({
      channel: 'STATUS',
      name: 'Diwali status',
      description: '',
      audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: [] },
      devices: ['ANDROID'],
      ignore_quiet: false,
      schedule: { when: 'DRAFT' },
      ends_at: null,
      open_ended: true,
      status: { media_url: VIDEO, media_type: 'VIDEO', caption: 'Happy Diwali', link_url: '/pod-ideas' },
    });
  });

  it('is nothing without an audience, which the server needs even of a draft', () => {
    expect(toDraftInput({ ...valid, audience: { kind: '', list_id: '', exclude_list_ids: [] } }, undefined)).toBeNull();
  });
});
