jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import mongoose, { Types } from 'mongoose';
import express from 'express';
import request from 'supertest';
import { logs } from '@observability/log';
import { MailPreferenceEventModel } from '@modules/content/mailPreference/mailPreference.model';
import { mailPreferenceService } from '@modules/content/mailPreference/mailPreference.service';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from '../../../emailCampaignRecipient.model';
import { MarketingCampaignModel, type IMarketingCampaign } from '../../../marketing.model';
import { buildCampaignTrackingRouter } from '../../../tracking.router';
import { campaignTrackingService } from '../../../tracking.service';
import { noteUnsubscribed, personalUrl } from '../../email/email.tracking';
import { CampaignEventModel } from '../../campaignEvent.model';
import { clicksByLink, eventsOf, heatmap, timeline, toEvent, whereAndOnWhat } from '../../campaignEvent.service';
import { CRAWLER, DESKTOP, PHONE, ago, events } from '../helpers';

/**
 * What one person did with the email they were sent: who opened it, who followed
 * which link and when, what a machine did instead, and who left.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const CAMPAIGN = '7a0c6f0e-1111-4222-8333-944445555666';
const HOUR = 3_600_000;
const app = () => express().use('/t', buildCampaignTrackingRouter());
const get = (path: string, agent = PHONE) => request(app()).get(path).set('user-agent', agent);

const campaignDoc = (over: Record<string, unknown> = {}) =>
  MarketingCampaignModel.create({
    campaign_id: CAMPAIGN,
    name: 'Diwali',
    audience: 'ALL_USERS',
    subject: 'Hello',
    mjml: '<mjml><mj-body><mj-text>Hello there</mj-text></mj-body></mjml>',
    status: 'SENT',
    engine: 2,
    tracked_links: [
      { url: 'https://duncit.com/pods', kind: 'CTA' },
      { url: 'https://m.duncit.test/unsubscribe', kind: 'UNSUBSCRIBE' },
      { url: 'https://duncit.com/{{city}}?n={{first_name|you}}', kind: 'LINK' },
    ],
    tracked_images: [{ url: 'https://cdn.duncit.test/a.png' }],
    utm: { source: 'email', medium: 'campaign', campaign: 'diwali-7a0c6f' },
    ...over,
  });

let seq = 0;
const recipient = (over: Partial<EmailCampaignRecipientDoc> = {}) => {
  seq += 1;
  return EmailCampaignRecipientModel.create({
    campaign_id: CAMPAIGN,
    key: `key-${seq}`,
    email: `p${seq}@x.com`,
    slot: `p${seq}@x.com`,
    name: 'Ana Rao',
    first_name: 'Ana',
    city: 'Pune',
    person_type: 'USER',
    person_id: new Types.ObjectId(),
    status: 'SENT',
    sent_at: ago(HOUR),
    ...over,
  });
};

const rowNow = async (row: { _id: Types.ObjectId }) => (await EmailCampaignRecipientModel.findById(row._id).lean<EmailCampaignRecipientDoc>()) as EmailCampaignRecipientDoc;
const campaignNow = async () => (await MarketingCampaignModel.findOne({ campaign_id: CAMPAIGN }).lean<IMarketingCampaign>()) as IMarketingCampaign;

describe('opening it', () => {
  it('counts the person once, every open they make, and keeps when and on what', async () => {
    await campaignDoc();
    const row = await recipient();
    const first = await get(`/t/o/${CAMPAIGN}?r=${row.key}`);
    expect([first.status, first.headers['content-type'], first.headers['cache-control']]).toEqual([200, 'image/gif', 'no-store, no-cache, must-revalidate, private']);
    await get(`/t/o/${CAMPAIGN}?r=${row.key}`, DESKTOP);
    expect(await rowNow(row)).toMatchObject({ opened_at: expect.any(Date), last_opened_at: expect.any(Date), open_count: 2 });
    expect(await campaignNow()).toMatchObject({ open_count: 2, unique_open_count: 1, machine_open_count: 0, first_opened_at: expect.any(Date) });
    expect((await events(CAMPAIGN)).map((event) => [event.kind, event.source, event.device_type, event.os, String(event.recipient_id)])).toEqual([
      ['OPENED', 'PIXEL', 'MOBILE', 'iOS', String(row._id)],
      ['OPENED', 'PIXEL', 'DESKTOP', 'Windows', String(row._id)],
    ]);
  });

  it('a picture that loads is an open too, but never a second one of the same read', async () => {
    await campaignDoc();
    const row = await recipient();
    const answer = await get(`/t/i/${CAMPAIGN}/0?r=${row.key}`);
    expect([answer.status, answer.headers.location]).toEqual([302, 'https://cdn.duncit.test/a.png']);
    expect(await rowNow(row)).toMatchObject({ opened_at: expect.any(Date), open_count: 0 });
    expect(await campaignNow()).toMatchObject({ open_count: 0, unique_open_count: 1, image_load_count: 1 });
  });

  it('what a machine fetched is kept, and counted as a machine’s alone', async () => {
    await campaignDoc();
    const row = await recipient();
    await get(`/t/o/${CAMPAIGN}?r=${row.key}`, CRAWLER);
    await get(`/t/o/${CAMPAIGN}?r=${row.key}`, CRAWLER);
    expect((await get(`/t/i/${CAMPAIGN}/0?r=${row.key}`, CRAWLER)).headers.location).toBe('https://cdn.duncit.test/a.png');
    expect(await rowNow(row)).toMatchObject({ opened_at: null, open_count: 0, machine_opened_at: expect.any(Date) });
    expect(await campaignNow()).toMatchObject({ open_count: 0, unique_open_count: 0, machine_open_count: 1, image_load_count: 0, first_opened_at: null });
    expect((await events(CAMPAIGN)).map((event) => event.machine)).toEqual([true, true, true]);
    // Nobody reads that fast: a scanner with a phone's name, the moment it landed.
    const quick = await recipient({ sent_at: ago(500) });
    await get(`/t/o/${CAMPAIGN}?r=${quick.key}`);
    expect((await rowNow(quick)).opened_at).toBeNull();
  });

  it('somebody else’s copy, a key that is not one, and an older campaign still count in total', async () => {
    await campaignDoc();
    await get(`/t/o/${CAMPAIGN}`);
    await get(`/t/o/${CAMPAIGN}?r=unknown`);
    await get(`/t/o/${CAMPAIGN}?r=${'x'.repeat(65)}`);
    await get(`/t/o/${CAMPAIGN}?r=a&r=b`);
    await get(`/t/o/${CAMPAIGN}`, CRAWLER);
    expect(await campaignNow()).toMatchObject({ open_count: 4, unique_open_count: 0 });
    expect(await events(CAMPAIGN)).toEqual([]);
    // A campaign that is not there: still a picture, never a broken one.
    expect((await get('/t/o/nothing')).status).toBe(200);
    expect((await get('/t/i/nothing/0')).headers['content-type']).toBe('image/gif');
  });

  it('a count that cannot be written never breaks the picture', async () => {
    const open = jest.spyOn(campaignTrackingService, 'recordOpen').mockRejectedValueOnce(new Error('no database'));
    const image = jest.spyOn(campaignTrackingService, 'recordImageLoad').mockRejectedValueOnce(new Error('no database'));
    expect((await get(`/t/o/${CAMPAIGN}`)).status).toBe(200);
    expect((await get(`/t/i/${CAMPAIGN}/0`)).headers['content-type']).toBe('image/gif');
    open.mockRestore();
    image.mockRestore();
  });
});

describe('following a link', () => {
  it('goes where it says with the campaign’s tags, counted for the person, the link and the campaign', async () => {
    await campaignDoc();
    const row = await recipient();
    const answer = await get(`/t/c/${CAMPAIGN}/0?r=${row.key}`);
    expect([answer.status, answer.headers.location]).toEqual([302, 'https://duncit.com/pods?utm_source=email&utm_medium=campaign&utm_campaign=diwali-7a0c6f']);
    await get(`/t/c/${CAMPAIGN}/0?r=${row.key}`);
    // A click with no open before it is one: pictures are often blocked.
    expect(await rowNow(row)).toMatchObject({ opened_at: expect.any(Date), open_count: 0, clicked_at: expect.any(Date), last_clicked_at: expect.any(Date), click_count: 2 });
    const doc = await campaignNow();
    expect(doc).toMatchObject({ click_count: 2, unique_click_count: 1, unique_open_count: 1 });
    expect(doc.tracked_links.map((link) => link.click_count)).toEqual([2, 0, 0]);
    const [event] = await events(CAMPAIGN);
    expect(toEvent(event)).toEqual({
      id: expect.any(String),
      kind: 'CLICKED',
      source: 'LINK',
      at: expect.any(String),
      link_index: 0,
      url: 'https://duncit.com/pods',
      platform: '',
      device_type: 'MOBILE',
      os: 'iOS',
      browser: 'Safari',
      country: '',
      region: '',
      city: '',
      recipient_id: String(row._id),
    });
  });

  it('a link that says something about the person is filled in as theirs', async () => {
    await campaignDoc({ utm: null });
    const row = await recipient({ city: 'New Delhi' });
    expect((await get(`/t/c/${CAMPAIGN}/2?r=${row.key}`)).headers.location).toBe('https://duncit.com/New%20Delhi?n=Ana');
    expect((await get(`/t/c/${CAMPAIGN}/2`)).headers.location).toBe('https://duncit.com/?n=you');
    expect(await personalUrl('https://duncit.com/a', { campaign_id: CAMPAIGN })).toBe('https://duncit.com/a');
  });

  it('a scanner that follows it is kept and never counted', async () => {
    await campaignDoc();
    const row = await recipient();
    expect((await get(`/t/c/${CAMPAIGN}/0?r=${row.key}`, CRAWLER)).status).toBe(302);
    await get(`/t/c/${CAMPAIGN}/0`, CRAWLER);
    expect(await rowNow(row)).toMatchObject({ clicked_at: null, click_count: 0, opened_at: null });
    expect(await campaignNow()).toMatchObject({ click_count: 0, unique_click_count: 0 });
    expect((await events(CAMPAIGN)).map((event) => [event.kind, event.machine])).toEqual([['CLICKED', true]]);
  });

  it('one that is not in the email goes nowhere', async () => {
    await campaignDoc();
    const answers = await Promise.all([get(`/t/c/${CAMPAIGN}/9`), get(`/t/c/${CAMPAIGN}/x`), get('/t/c/nothing/0')]);
    expect(answers.map((answer) => [answer.status, answer.text])).toEqual(Array.from({ length: 3 }, () => [404, 'This link has expired.']));
  });
});

describe('leaving', () => {
  /** The campaign hears of it a moment after the preference is saved. */
  const soon = async (is: () => Promise<boolean>) => {
    for (let wait = 0; wait < 100 && !(await is()); wait += 1) await new Promise((resolve) => setTimeout(resolve, 20));
  };
  const OWN_PAGE = '/unsubscribe?e=';

  it('the link in the email opens their own page, and is reading the message rather than liking it', async () => {
    await campaignDoc();
    const row = await recipient();
    const answer = await get(`/t/c/${CAMPAIGN}/1?r=${row.key}`);
    expect(answer.headers.location).toContain(OWN_PAGE);
    const ref = encodeURIComponent(`campaign:${CAMPAIGN}`);
    expect(answer.headers.location).toContain(`r=${ref}`);
    expect(await rowNow(row)).toMatchObject({ opened_at: expect.any(Date), clicked_at: null, click_count: 0 });
    expect(await campaignNow()).toMatchObject({ unique_open_count: 1, unique_click_count: 0, click_count: 1 });
    // A copy with no key, or a key that is nobody's, goes where the email says.
    expect((await get(`/t/c/${CAMPAIGN}/1`)).headers.location).toBe('https://m.duncit.test/unsubscribe');
    // A machine that follows it has read nothing.
    const other = await recipient();
    await get(`/t/c/${CAMPAIGN}/1?r=${other.key}`, CRAWLER);
    expect((await rowNow(other)).opened_at).toBeNull();
  });

  it('a mail app’s own button needs no page, and answers the same whoever asks', async () => {
    await campaignDoc();
    const row = await recipient();
    const answers = [await request(app()).post(`/t/u/${CAMPAIGN}?r=${row.key}`), await request(app()).post(`/t/u/${CAMPAIGN}?r=nobody`), await request(app()).post(`/t/u/${CAMPAIGN}`)];
    expect(answers.map((answer) => [answer.status, answer.text])).toEqual(Array.from({ length: 3 }, () => [200, 'OK']));
    await soon(async () => (await campaignNow()).unsubscribe_count > 0);
    expect(await rowNow(row)).toMatchObject({ unsubscribed_at: expect.any(Date) });
    expect(await campaignNow()).toMatchObject({ unsubscribe_count: 1 });
    await soon(async () => (await events(CAMPAIGN)).length > 0);
    expect((await events(CAMPAIGN)).map((event) => [event.kind, event.source])).toEqual([['UNSUBSCRIBED', 'PAGE']]);
    expect(await MailPreferenceEventModel.findOne({ email: row.email, category: 'marketing' }).lean()).toMatchObject({ enabled: false, trigger: 'UNSUBSCRIBE_LINK', ref: `campaign:${CAMPAIGN}` });
    expect(await mailPreferenceService.allows(row.email, 'marketing')).toBe(false);
    // Once: asking again changes nothing.
    await request(app()).post(`/t/u/${CAMPAIGN}?r=${row.key}`);
    await noteUnsubscribed(CAMPAIGN, row.email);
    expect((await campaignNow()).unsubscribe_count).toBe(1);
  });

  it('the same address opened as a page goes to theirs, or says it is over', async () => {
    await campaignDoc();
    const row = await recipient();
    expect((await get(`/t/u/${CAMPAIGN}?r=${row.key}`)).headers.location).toContain(OWN_PAGE);
    const gone = await get(`/t/u/${CAMPAIGN}?r=nobody`);
    expect([gone.status, gone.text]).toEqual([404, 'This link has expired.']);
  });

  it('an answer that could not be kept is reported, and the mail app is told nothing', async () => {
    await campaignDoc();
    const row = await recipient();
    const set = jest.spyOn(mailPreferenceService, 'set').mockRejectedValueOnce(new Error('no database'));
    expect((await request(app()).post(`/t/u/${CAMPAIGN}?r=${row.key}`)).status).toBe(200);
    set.mockRestore();
  });

  it('a campaign that cannot be told of it changes nothing for the person: they are out', async () => {
    await campaignDoc();
    const row = await recipient();
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
    const find = jest.spyOn(EmailCampaignRecipientModel, 'findOne').mockImplementation(() => {
      throw new Error('no database');
    });
    await mailPreferenceService.set({ email: row.email, category: 'marketing', enabled: false, ref: `campaign:${CAMPAIGN}`, confirm: false });
    await soon(async () => warn.mock.calls.length > 0);
    expect(warn).toHaveBeenCalledWith('mailPreference', 'noteOnCampaign', { error: expect.any(Error), campaign_id: CAMPAIGN });
    expect(await mailPreferenceService.allows(row.email, 'marketing')).toBe(false);
    find.mockRestore();
    warn.mockRestore();
  });

  it('a change that names no campaign, or is not about marketing, is no campaign’s', async () => {
    await campaignDoc();
    const row = await recipient();
    await mailPreferenceService.set({ email: row.email, category: 'marketing', enabled: false, ref: 'template:welcome', confirm: false });
    await mailPreferenceService.set({ email: row.email, category: 'marketing', enabled: true, ref: `campaign:${CAMPAIGN}` });
    expect((await campaignNow()).unsubscribe_count).toBe(0);
  });

  it('somebody the campaign never wrote to, or who already left, is not counted', async () => {
    await campaignDoc();
    await noteUnsubscribed(CAMPAIGN, 'stranger@x.com');
    const row = await recipient({ unsubscribed_at: ago(HOUR) });
    await noteUnsubscribed(CAMPAIGN, row.email);
    expect((await campaignNow()).unsubscribe_count).toBe(0);
  });
});

describe('what all of it comes to', () => {
  const AT = new Date('2026-11-25T04:40:00.000Z'); // 10:10 in India, a Wednesday.
  const event = (over: Record<string, unknown>) =>
    CampaignEventModel.create({ channel: 'EMAIL', campaign_id: CAMPAIGN, kind: 'OPENED', source: 'PIXEL', at: AT, ...over });

  it('by hour and by day in the admin’s zone, by weekday and hour, and by device and place', async () => {
    const row = new Types.ObjectId();
    await event({ device_type: 'MOBILE', os: 'iOS', browser: 'Safari', country: 'IN', city: 'Pune', platform: 'IOS' });
    await event({ kind: 'VIEWED', device_type: 'MOBILE', at: new Date(AT.getTime() + 5 * 60_000) });
    await event({ kind: 'DELIVERED', at: AT });
    await event({ kind: 'CLICKED', source: 'LINK', link_index: 0, recipient_id: row, device_type: 'DESKTOP', at: new Date(AT.getTime() + HOUR) });
    await event({ kind: 'CLICKED', source: 'LINK', link_index: 0, recipient_id: row, at: new Date(AT.getTime() + 2 * HOUR) });
    await event({ kind: 'CLICKED', source: 'LINK', link_index: 0 });
    await event({ kind: 'CLICKED', source: 'LINK', link_index: 1, machine: true });
    const match = { campaign_id: CAMPAIGN };
    expect(await timeline(match, 'hour')).toEqual([
      { at: '2026-11-25T10:00', opened: 2, clicked: 1, delivered: 1 },
      { at: '2026-11-25T11:00', opened: 0, clicked: 1, delivered: 0 },
      { at: '2026-11-25T12:00', opened: 0, clicked: 1, delivered: 0 },
    ]);
    expect(await timeline(match, 'day')).toEqual([{ at: '2026-11-25', opened: 2, clicked: 3, delivered: 1 }]);
    expect(await heatmap(match)).toEqual([
      { weekday: 4, hour: 10, count: 3 },
      { weekday: 4, hour: 11, count: 1 },
      { weekday: 4, hour: 12, count: 1 },
    ]);
    expect(await whereAndOnWhat(CAMPAIGN)).toEqual({
      devices: [{ label: 'MOBILE', count: 2 }, { label: 'DESKTOP', count: 1 }],
      systems: [{ label: 'iOS', count: 1 }],
      browsers: [{ label: 'Safari', count: 1 }],
      countries: [{ label: 'IN', count: 1 }],
      cities: [{ label: 'Pune', count: 1 }],
      platforms: [{ label: 'IOS', count: 1 }],
    });
    expect((await whereAndOnWhat([CAMPAIGN, 'other'])).devices).toHaveLength(2);
    const links = await clicksByLink(CAMPAIGN);
    expect([...links.keys()]).toEqual([0]);
    // Two clicks by one person, and one by somebody unknown.
    expect(links.get(0)).toMatchObject({ clicks: 3, people: 2, last_at: new Date(AT.getTime() + 2 * HOUR) });
    const theirs = await eventsOf(row);
    expect(theirs.map((one) => one.at.getTime())).toEqual([AT.getTime() + HOUR, AT.getTime() + 2 * HOUR]);
    expect(toEvent(theirs[0]).recipient_id).toBe(String(row));
    const [nobodys] = await events(CAMPAIGN);
    expect(toEvent(nobodys).recipient_id).toBeNull();
  });
});
