import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { APP_LIMITS as SERVER_LIMITS } from '../../../../server/src/modules/crm/marketing/campaigns/campaign.limits';
import { isPathOrWebLink } from '../../../../server/src/utils/url';
import { endText, mediaTypeLabel, notificationRows, popupRows, statusRows, UTM_SAMPLE } from '../../src/pages/campaigns/app/app-copy';
import { APP_LIMITS, isAppLink, isStatusLink, isUploaded } from '../../src/pages/campaigns/app/app-rules';
import { notificationTiles, shownTiles } from '../../src/pages/campaigns/app/overview/app-tiles';
import type { CampaignChannel } from '../../src/pages/campaigns/channels';
import { actionLabel } from '../../src/pages/campaigns/labels';
import type { CampaignNumbers } from '../../src/pages/campaigns/rates';
import { confirmOf } from '../../src/pages/campaigns/shared/action-copy';
import { makeCampaign, makeCampaignStats } from '../mocks';
import { makeNotification, makePopup, makeStatus } from '../mocks/app-campaigns.mock';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const numbers = { count: (value: number) => value.toLocaleString('en-IN') } as CampaignNumbers;
const formatDateTime = (value: string) => `on ${value}`;

const serverFile = (path: string) => readFileSync(resolve(process.cwd(), '../../server/src/modules', path), 'utf8');

const LINKS = ['/earn', '/pod ideas', '/', 'https://duncit.com/a?b=1#c', 'http://duncit.com', 'HTTPS://DUNCIT.COM', 'https://dun cit.com', 'javascript:alert(1)', 'intent://scan', 'duncit.com', 'mailto:a@b.co'];

describe('what the server holds an app campaign to', () => {
  it('is what its forms hold it to', () => {
    expect(APP_LIMITS).toEqual(SERVER_LIMITS);
  });

  it.each(LINKS)('takes the same links: %s', (link) => {
    expect(isAppLink(link)).toBe(isPathOrWebLink(link));
  });

  it.each(LINKS)('takes the same links of a status: %s', (link) => {
    // Not exported there: read as it is written.
    const [, pattern] = /const LINK_URL = \/(.+)\/;/.exec(serverFile('engagement/officialStatus/officialStatus.validator.ts')) ?? [];
    expect(isStatusLink(link)).toBe(new RegExp(pattern).test(link));
  });

  it('is a file that was uploaded', () => {
    expect(isUploaded('https://ik.imagekit.io/duncit/a.jpg')).toBe(true);
    expect(['', 'a.jpg', 'data:image/png;base64,AA', 'ftp://duncit.com/a.jpg'].some(isUploaded)).toBe(false);
  });

  it.each([
    ['NOTIFICATION', 'push'],
    ['POPUP', 'app_popup'],
    ['STATUS', 'app_status'],
  ] as const)('tags the links of %s as its note says', (channel, source) => {
    expect(UTM_SAMPLE[channel]).toContain(`utm_source=${source}&`);
    expect(serverFile('crm/marketing/campaigns/campaignUtm.ts')).toContain(`  ${channel}: '${source}',`);
  });
});

describe('what each says, in words', () => {
  const words = (rows: { label: string; value: unknown }[]) => rows.map(({ label, value }) => [label, value]);

  it('is a notification’s words, its link, and whether it makes a sound', () => {
    expect(words(notificationRows(t, makeNotification()))).toEqual([
      ['Title', 'Pods this weekend'],
      ['Message', 'See what is on near you'],
      ['Link', '/pod-ideas'],
      ['Push', 'Yes'],
    ]);
    expect(words(notificationRows(t, makeNotification({ title: '', body: '', link_url: '', silent: true })))).toEqual([
      ['Title', '—'],
      ['Message', '—'],
      ['Link', '—'],
      ['Push', 'Inbox only, no push'],
    ]);
  });

  it('is a popup’s button, and whether it can be closed by one', () => {
    expect(words(popupRows(t, makePopup()))).toEqual([
      ['Button text', 'See pods'],
      ['Button link', '/pod-ideas'],
      ['Show a close button', 'Yes'],
    ]);
    expect(words(popupRows(t, makePopup({ cta_label: '', cta_url: '', close_button_enabled: false })))).toEqual([
      ['Button text', '—'],
      ['Button link', '—'],
      ['Show a close button', 'No'],
    ]);
  });

  it('is a status’s kind of slide, its words and its link', () => {
    expect(words(statusRows(t, makeStatus()))).toEqual([
      ['Media', 'Video'],
      ['Caption', 'Happy Diwali'],
      ['Tap-through link', '/pod-ideas'],
    ]);
    expect(words(statusRows(t, makeStatus({ media_type: 'IMAGE', caption: '', link_url: '' })))).toEqual([
      ['Media', 'Image'],
      ['Caption', '—'],
      ['Tap-through link', '—'],
    ]);
    expect(mediaTypeLabel(t, 'VIDEO')).toBe('Video');
  });

  it('is until when it is shown', () => {
    expect(endText(t, { ends_at: '2026-12-01', open_ended: false }, formatDateTime)).toBe('on 2026-12-01');
    expect(endText(t, { ends_at: null, open_ended: true }, formatDateTime)).toBe('Somebody ends it');
    expect(endText(t, { ends_at: null, open_ended: false }, formatDateTime)).toBe('After the days Campaign Settings say');
  });
});

describe('what is done with each, in words', () => {
  const asked = (action: 'LAUNCH' | 'CANCEL', channel: CampaignChannel) => {
    const { question, done } = confirmOf(t, action, makeCampaign({ channel }));
    return [question.title, question.message, question.confirmLabel, done];
  };

  it.each(['POPUP', 'STATUS'] as const)('%s is shown, and never sent', (channel) => {
    expect(asked('LAUNCH', channel)).toEqual(['Show this campaign now?', '“Diwali offer” goes on air right away.', 'Show now', 'The campaign is going on air.']);
    expect(asked('CANCEL', channel)).toEqual(['Cancel this campaign?', '“Diwali offer” is never shown. This cannot be undone.', 'Cancel campaign', 'Campaign cancelled.']);
    expect(actionLabel(t, 'LAUNCH', channel)).toBe('Show now');
  });

  it.each(['NOTIFICATION', 'EMAIL', 'WHATSAPP', 'INSTAGRAM'] as const)('%s is sent', (channel) => {
    expect(asked('LAUNCH', channel)).toEqual(['Send this campaign now?', '“Diwali offer” starts going out right away.', 'Send now', 'The campaign is going out.']);
    expect(actionLabel(t, 'LAUNCH', channel)).toBe('Send now');
  });

  it('is never shown where somebody is never reached, and the other way round', () => {
    expect(asked('CANCEL', 'NOTIFICATION')[1]).toBe('Whoever “Diwali offer” has not reached yet never gets it. This cannot be undone.');
    expect(asked('CANCEL', 'INSTAGRAM')[1]).toBe('Posts of “Diwali offer” that are not out yet never go out. This cannot be undone.');
  });

  it('is called the same where nobody says which it is of', () => {
    expect(actionLabel(t, 'LAUNCH')).toBe('Send now');
  });
});

describe('what each came to', () => {
  const tiles = (list: { key: string; value: string }[]) => Object.fromEntries(list.map(({ key, value }) => [key, value]));
  const stats = makeCampaignStats({ sent: 1200, dismissed: 34 });

  it('is who has a notification, and what became of its push', () => {
    const campaign = makeCampaign({ channel: 'NOTIFICATION', stats });
    const app = { push_delivered: 2100, push_failed: 12, notification: makeNotification() };
    expect(tiles(notificationTiles({ t, numbers, campaign, app }))).toEqual({ inbox: '1,200', 'push-delivered': '2,100', 'push-refused': '12' });
    expect(tiles(notificationTiles({ t, numbers, campaign, app: { ...app, notification: null } }))).toHaveProperty('push-delivered');
  });

  it('says nothing of a push that was never sent', () => {
    const campaign = makeCampaign({ channel: 'NOTIFICATION', stats });
    expect(tiles(notificationTiles({ t, numbers, campaign, app: { push_delivered: 0, push_failed: 0, notification: makeNotification({ silent: true }) } }))).toEqual({ inbox: '1,200' });
  });

  it('is who a popup is shown to, who closed it, and until when while it is on air', () => {
    const popup = (over: Partial<Parameters<typeof makeCampaign>[0]>) => tiles(shownTiles({ t, numbers, campaign: makeCampaign({ channel: 'POPUP', stats, ...over }), formatDateTime }));
    expect(popup({ state: 'LIVE', ends_at: '2026-12-01' })).toEqual({ 'shown-to': '1,200', dismissed: '34', 'on-air': 'on 2026-12-01' });
    expect(popup({ state: 'LIVE', ends_at: null })['on-air']).toBe('Somebody ends it');
    expect(popup({ state: 'ENDED', ends_at: '2026-12-01' })).toEqual({ 'shown-to': '1,200', dismissed: '34' });
  });

  it('counts nobody closing a status: it passes by itself', () => {
    expect(tiles(shownTiles({ t, numbers, campaign: makeCampaign({ channel: 'STATUS', state: 'ENDED', stats }), formatDateTime }))).toEqual({ 'shown-to': '1,200' });
  });
});
