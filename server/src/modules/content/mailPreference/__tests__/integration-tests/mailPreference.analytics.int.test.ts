/**
 * The change log the Communications console reads: the table (names, campaign
 * names, filters), one change in full, and the headline numbers over a window.
 */
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { MarketingCampaignModel } from '@modules/crm/marketing/marketing.model';
import type { TableQueryInput } from '@utils/table-query';
import { mailPreferenceAnalytics as analytics } from '../../mailPreference.analytics';
import { MAIL_PREFERENCE_CATEGORIES, OPTIONAL_MAIL_CATEGORIES } from '../../mailPreference.categories';
import { MailPreferenceEventModel, MailPreferenceModel } from '../../mailPreference.model';

const EMAIL = 'asha@x.in';
const at = (iso: string) => new Date(iso);

const event = (over: Record<string, unknown> = {}) =>
  MailPreferenceEventModel.create({
    email: EMAIL,
    category: 'marketing',
    enabled: false,
    source: 'MWEB',
    source_detail: 'mweb.duncit.com',
    trigger: 'SETTINGS',
    created_at: at('2026-11-20T10:00:00.000Z'),
    ...over,
  });

const campaign = (campaign_id: string, name: string) =>
  MarketingCampaignModel.create({
    campaign_id,
    name,
    channel: 'EMAIL',
    audience: 'ALL_USERS',
    subject: 'Pods near you',
    mjml: '<mjml></mjml>',
  });

describe('logsTable', () => {
  it('answers each change with who, how, why and which campaign it was', async () => {
    const asha = await UserModel.create({ auth: { email: EMAIL }, profile: { first_name: 'Asha', last_name: 'Rao' } });
    await campaign('diwali-2026', 'Diwali pods');
    const doc = await event({
      user_id: asha._id,
      trigger: 'UNSUBSCRIBE_LINK',
      ref: 'campaign:diwali-2026',
      reason: 'TOO_MANY',
      reason_at: at('2026-11-20T10:05:00.000Z'),
    });
    const page = await analytics.logsTable();
    expect(page).toMatchObject({ total: 1, page: 1 });
    expect(page.rows).toEqual([
      {
        id: String(doc._id),
        email: EMAIL,
        user_id: String(asha._id),
        user_name: 'Asha Rao',
        category: 'marketing',
        enabled: false,
        source: 'MWEB',
        source_detail: 'mweb.duncit.com',
        trigger: 'UNSUBSCRIBE_LINK',
        reason: 'TOO_MANY',
        reason_at: '2026-11-20T10:05:00.000Z',
        wording: '',
        wording_version: '',
        ref_kind: 'campaign',
        ref_id: 'diwali-2026',
        ref_name: 'Diwali pods',
        created_at: '2026-11-20T10:00:00.000Z',
      },
    ]);
  });

  it('reads a row from before any of this was recorded as empty, never as null', async () => {
    await MailPreferenceEventModel.collection.insertOne({
      email: 'old@x.in',
      category: 'marketing',
      enabled: false,
      source: 'PORTAL',
      created_at: at('2025-01-01T00:00:00.000Z'),
    });
    const [row] = (await analytics.logsTable()).rows;
    expect(row).toMatchObject({
      user_id: null,
      user_name: '',
      source_detail: '',
      trigger: '',
      reason: '',
      reason_at: null,
      ref_kind: '',
      ref_id: '',
      ref_name: '',
    });
  });

  it('reads what was stored as nothing the same way', async () => {
    await MailPreferenceEventModel.collection.insertOne({
      email: 'old@x.in',
      category: 'marketing',
      enabled: false,
      source: null,
      source_detail: null,
      trigger: null,
      reason: null,
      ref: null,
      created_at: null,
    } as never);
    const [row] = (await analytics.logsTable()).rows;
    expect(row).toMatchObject({ source_detail: '', trigger: '', reason: '', ref_kind: '', ref_id: '', ref_name: '', created_at: null });
  });

  it('names a deleted campaign by its id, and a template by its slug', async () => {
    await event({ ref: 'campaign:gone-1', created_at: at('2026-11-20T11:00:00.000Z') });
    await event({ ref: 'template:pod-reminder', created_at: at('2026-11-20T10:00:00.000Z') });
    const { rows } = await analytics.logsTable();
    expect(rows.map((row) => [row.ref_kind, row.ref_id, row.ref_name])).toEqual([
      ['campaign', 'gone-1', 'gone-1'],
      ['template', 'pod-reminder', 'pod-reminder'],
    ]);
  });

  it('is newest first, and filters by what the person did and why', async () => {
    await event({ trigger: 'SIGNUP', created_at: at('2026-11-01T00:00:00.000Z') });
    await event({ trigger: 'UNSUBSCRIBE_LINK', reason: 'PRIVACY', created_at: at('2026-11-03T00:00:00.000Z') });
    await event({ trigger: 'SETTINGS', enabled: true, created_at: at('2026-11-02T00:00:00.000Z') });
    const triggers = async (filters: TableQueryInput['filters']) =>
      (await analytics.logsTable({ filters })).rows.map((row) => row.trigger);

    expect((await analytics.logsTable()).rows.map((row) => row.trigger)).toEqual(['UNSUBSCRIBE_LINK', 'SETTINGS', 'SIGNUP']);
    expect(await triggers([{ field: 'trigger', op: 'eq', value: 'SIGNUP' }])).toEqual(['SIGNUP']);
    expect(await triggers([{ field: 'reason', op: 'eq', value: 'PRIVACY' }])).toEqual(['UNSUBSCRIBE_LINK']);
    expect(await triggers([{ field: 'reason', op: 'eq', value: 'OTHER' }])).toEqual([]);
  });

  it('sorts and pages the way the table asks', async () => {
    await event({ email: 'b@x.in', trigger: 'SETTINGS' });
    await event({ email: 'a@x.in', trigger: 'SIGNUP' });
    await event({ email: 'c@x.in', trigger: 'UNSUBSCRIBE_LINK' });
    const page = await analytics.logsTable({ sort_by: 'trigger', sort_dir: 'asc', page: 2, page_size: 1 });
    expect(page).toMatchObject({ total: 3, page: 2, page_size: 1 });
    expect(page.rows.map((row) => row.email)).toEqual(['a@x.in']);
  });
});

describe('logDetail', () => {
  it('is the change, what the person receives today and everything else they changed, newest first', async () => {
    await MailPreferenceModel.create({ email: EMAIL, opted_out: ['marketing'] });
    const first = await event({ trigger: 'SIGNUP', created_at: at('2026-11-01T00:00:00.000Z') });
    const back = await event({ enabled: true, created_at: at('2026-11-02T00:00:00.000Z') });
    const again = await event({ created_at: at('2026-11-03T00:00:00.000Z'), ref: 'template:welcome' });
    await event({ email: 'ravi@x.in', created_at: at('2026-11-04T00:00:00.000Z') });

    const detail = await analytics.logDetail(String(back._id));
    expect(detail?.log).toMatchObject({ id: String(back._id), enabled: true });
    expect(detail?.history.map((row) => row.id)).toEqual([again, back, first].map((doc) => String(doc._id)));
    expect(detail?.history[0]).toMatchObject({ ref_kind: 'template', ref_name: 'welcome' });
    expect(detail?.preference.email).toBe(EMAIL);
    expect(detail?.preference.categories.map((row) => row.category)).toEqual(MAIL_PREFERENCE_CATEGORIES);
    expect(detail?.preference.categories.find((row) => row.category === 'marketing')).toMatchObject({ enabled: false });
    expect(detail?.preference.categories.find((row) => row.category === 'billing')).toMatchObject({ enabled: true, required: true });
  });

  it('shows a person with no preference sheet as receiving everything', async () => {
    const doc = await event({ enabled: true });
    const detail = await analytics.logDetail(String(doc._id));
    expect(detail?.preference.updated_at).toBeNull();
    expect(detail?.preference.categories.every((row) => row.enabled)).toBe(true);
  });

  it('lists at most 100 changes of one address', async () => {
    const start = at('2026-01-01T00:00:00.000Z').getTime();
    await MailPreferenceEventModel.insertMany(
      Array.from({ length: 101 }, (_, i) => ({
        email: EMAIL,
        category: 'marketing',
        enabled: i % 2 === 0,
        created_at: new Date(start + i * 60_000),
      }))
    );
    const [oldest] = await MailPreferenceEventModel.find({}).sort({ created_at: 1 }).limit(1);
    const detail = await analytics.logDetail(String(oldest._id));
    expect(detail?.history).toHaveLength(100);
    // The oldest is the one left out, and it still opens on its own.
    expect(detail?.history.some((row) => row.id === String(oldest._id))).toBe(false);
    expect(detail?.log.id).toBe(String(oldest._id));
  });

  it.each([
    ['not an id', 'abc'],
    ['empty', ''],
    ['the id of a change that is gone', String(new Types.ObjectId())],
  ])('answers null when it is %s', async (_name, id) => {
    await event();
    await expect(analytics.logDetail(id)).resolves.toBeNull();
  });
});

describe('summary', () => {
  it.each([
    [undefined, 30],
    [null, 30],
    [0, 30],
    [-5, 30],
    [Number.NaN, 30],
    [7.9, 7],
    [365, 365],
    [10_000, 365],
  ])('reads a window of %s as %s days, never the number the client sent', async (asked, days) => {
    const summary = await analytics.summary(asked);
    expect(summary).toMatchObject({ range_days: days, people_opted_out: 0, people_opted_out_all: 0, opt_outs: 0, opt_ins: 0 });
    expect(summary.by_source).toEqual([]);
    expect(summary.by_category.every((row) => row.opted_out_now === 0)).toBe(true);
  });

  it('counts people by their state today and changes by the window', async () => {
    await MailPreferenceModel.create([
      { email: EMAIL, opted_out: ['marketing'] },
      { email: 'ravi@x.in', opted_out: [...OPTIONAL_MAIL_CATEGORIES] },
      { email: 'meera@x.in', opted_out: [] },
    ]);
    const recent = new Date(Date.now() - 60_000);
    await event({ created_at: recent });
    await event({ created_at: recent, enabled: true, source: 'PORTAL' });
    await event({ created_at: recent, source: 'PORTAL' });
    await event({ created_at: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000) });

    const summary = await analytics.summary(30);
    expect(summary).toMatchObject({ range_days: 30, people_opted_out: 2, people_opted_out_all: 1, opt_outs: 2, opt_ins: 1 });
    expect(summary.by_category.find((row) => row.category === 'marketing')).toEqual({
      category: 'marketing',
      opted_out_now: 2,
      opt_outs: 2,
      opt_ins: 1,
    });
    expect(summary.by_source).toEqual([
      { key: 'PORTAL', count: 2 },
      { key: 'MWEB', count: 1 },
    ]);
  });
});
