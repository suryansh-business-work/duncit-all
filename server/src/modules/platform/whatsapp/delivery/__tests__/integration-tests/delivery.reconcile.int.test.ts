jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(() => Promise.resolve('')) }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } } }));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({ isProjectApiConfigured: jest.fn(), listCampaigns: jest.fn() }));
jest.mock('@modules/platform/aisensy/aisensy.insights', () => ({
  AISENSY_OUTCOMES: jest.requireActual('@modules/platform/aisensy/aisensy.insights').AISENSY_OUTCOMES,
  campaignOutcome: jest.fn(),
}));

import mongoose, { Types } from 'mongoose';
import type { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { campaignOutcome, type AisensyContactOutcome, type AisensyOutcome } from '@modules/platform/aisensy/aisensy.insights';
import { isProjectApiConfigured, listCampaigns, type AisensyCampaign } from '@modules/platform/aisensy/aisensy.project';
import { WaMessageLogModel, type IWaMessageLog } from '../../../waMessageLog.model';
import { dueFilter, reconcileDue, reconcileMessage, reconcileRows } from '../../delivery.reconcile';

/**
 * Asking AiSensy what became of messages no receipt told us about: matched by
 * number and by time, written through the one receipt writer, and never a
 * reason to send anything.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOW = new Date('2026-12-05T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);

const configured = jest.mocked(isProjectApiConfigured);
const campaigns = jest.mocked(listCampaigns);
const outcome = jest.mocked(campaignOutcome);

const campaign = (name: string, id: string): AisensyCampaign => ({ id, name, status: 'LIVE', template_name: 't', type: 'API', media_url: '', media_filename: '' });
const contact = (over: Partial<AisensyContactOutcome>): AisensyContactOutcome => ({ number: '', sent_at: null, delivered_at: null, read_at: null, failed_at: null, failure_code: '', failure_reason: '', ...over });
const heard = (by: Partial<Record<AisensyOutcome, AisensyContactOutcome[]>>) => outcome.mockImplementation((_id, which) => Promise.resolve(by[which] ?? []));

beforeEach(() => {
  configured.mockReset().mockResolvedValue(true);
  campaigns.mockReset().mockResolvedValue([campaign('welcome', 'c-welcome'), campaign('nameless', '')]);
  outcome.mockReset().mockResolvedValue([]);
});

let seq = 0;
const sent = (over: Partial<IWaMessageLog> = {}) => {
  seq += 1;
  return WaMessageLogModel.create({
    event_key: 'USER_WELCOME',
    campaign: 'welcome',
    entity_id: `e-${seq}`,
    destination: `91987650${String(seq).padStart(4, '0')}`,
    status: 'SENT',
    submitted_message_id: `m-${seq}`,
    created_at: ago(HOUR),
    ...over,
  });
};
const rowNow = async (id: Types.ObjectId) => (await WaMessageLogModel.findById(id).lean<IWaMessageLog>()) as IWaMessageLog;

describe('reconcileRows', () => {
  it('is nothing for no rows, and asks nobody', async () => {
    expect(await reconcileRows([])).toEqual([]);
    expect(campaigns).not.toHaveBeenCalled();
  });

  it('asks each campaign once per outcome over the messages’ window, and writes what it hears with AiSensy’s times', async () => {
    const a = await sent({ created_at: ago(2 * HOUR) });
    const b = await sent({ created_at: ago(HOUR) });
    const c = await sent();
    const d = await sent();
    const delivered_at = ago(110 * MINUTE);
    const read_at = ago(50 * MINUTE);
    heard({
      DELIVERED: [contact({ number: a.destination, delivered_at })],
      READ: [contact({ number: b.destination, read_at })],
      CLICKED: [contact({ number: c.destination })],
      FAILED: [contact({ number: d.destination, failed_at: ago(40 * MINUTE), failure_code: '131026', failure_reason: 'Not on WhatsApp' })],
    });
    const results = await reconcileRows([a, b, c, d], NOW);
    expect(outcome.mock.calls.map((call) => call[1])).toEqual(['DELIVERED', 'READ', 'REPLIED', 'CLICKED', 'FAILED']);
    expect(outcome).toHaveBeenCalledWith('c-welcome', 'DELIVERED', new Date(ago(2 * HOUR).getTime() - 5 * MINUTE), NOW);
    expect(results.map((result) => result.found.map((found) => found.state))).toEqual([['DELIVERED'], ['READ'], ['READ'], ['FAILED']]);
    expect((await rowNow(a._id)).delivered_at).toEqual(delivered_at);
    expect((await rowNow(b._id)).read_at).toEqual(read_at);
    // A click proves it was read; AiSensy gives no time for it, so it is the moment it was asked.
    expect((await rowNow(c._id)).read_at).toEqual(NOW);
    expect(await rowNow(d._id)).toMatchObject({ failed_at: ago(40 * MINUTE), failure_code: '131026', failure_reason: 'Not on WhatsApp', provider_status: 'FAILED' });
    expect((await rowNow(a._id)).delivery_events[0]).toMatchObject({ source: 'RECONCILE', detail: 'DELIVERED' });
    for (const row of await Promise.all([a, b, c, d].map((one) => rowNow(one._id)))) expect(row).toMatchObject({ last_checked_at: NOW, check_error: '' });
  });

  it('ends the window at the last message’s UNKNOWN line when that is before now', async () => {
    const old = await sent({ created_at: ago(100 * HOUR) });
    await reconcileRows([old], NOW);
    expect(outcome).toHaveBeenCalledWith('c-welcome', 'DELIVERED', expect.any(Date), new Date(ago(100 * HOUR).getTime() + 72 * HOUR));
  });

  it('reads a reply without a time as heard now, and keeps the delivery it implies', async () => {
    const row = await sent();
    heard({ REPLIED: [contact({ number: row.destination })] });
    await reconcileRows([row], NOW);
    expect(await rowNow(row._id)).toMatchObject({ replied_at: NOW, delivered_at: NOW });
  });

  it('only takes a figure for the send nearest to when AiSensy says it went', async () => {
    const row = await sent({ created_at: ago(3 * HOUR) });
    heard({ DELIVERED: [contact({ number: row.destination, sent_at: ago(HOUR), delivered_at: ago(HOUR) })] });
    const [result] = await reconcileRows([row], NOW);
    expect(result.found).toEqual([]);
    expect((await rowNow(row._id)).delivered_at).toBeNull();
    heard({ DELIVERED: [contact({ number: row.destination, sent_at: ago(3 * HOUR - 20 * MINUTE), delivered_at: ago(2 * HOUR) })] });
    expect((await reconcileRows([row], NOW))[0].found).toHaveLength(1);
  });

  it('says so for a campaign AiSensy does not have, or has without an id, without asking it', async () => {
    const lost = await sent({ campaign: 'renamed' });
    const nameless = await sent({ campaign: 'nameless' });
    const results = await reconcileRows([lost, nameless], NOW);
    expect(results.map((result) => result.error)).toEqual(['AiSensy has no campaign named "renamed" to read delivery from', 'AiSensy has no campaign named "nameless" to read delivery from']);
    expect(outcome).not.toHaveBeenCalled();
    expect((await rowNow(lost._id)).check_error).toBe('AiSensy has no campaign named "renamed" to read delivery from');
  });

  it('records AiSensy failing to answer on every message of that campaign, and carries on with the next', async () => {
    campaigns.mockResolvedValue([campaign('welcome', 'c-welcome'), campaign('promo', 'c-promo')]);
    const a = await sent();
    const b = await sent({ campaign: 'promo' });
    outcome.mockImplementation((id) => (id === 'c-welcome' ? Promise.reject(new Error(`timeout ${'t'.repeat(400)}`)) : Promise.resolve([])));
    const results = await reconcileRows([a, b], NOW);
    expect(results[0].error).toHaveLength(300);
    expect(results[1].error).toBe('');
    outcome.mockRejectedValue('down');
    expect((await reconcileRows([a], NOW))[0].error).toBe('AiSensy did not answer');
  });
});

describe('reconcileMessage', () => {
  const refusal = async (promise: Promise<unknown>) => {
    const error = (await promise.then(
      () => null,
      (error_: unknown) => error_
    )) as GraphQLError;
    return { code: error.extensions.code, message: error.message };
  };

  it('asks AiSensy about one message now', async () => {
    const row = await sent();
    heard({ DELIVERED: [contact({ number: row.destination, delivered_at: ago(MINUTE) })] });
    expect(await reconcileMessage(String(row._id), NOW)).toMatchObject({ id: String(row._id), error: '', found: [{ state: 'DELIVERED', changed: true }] });
  });

  it('refuses when the Project API is not set up', async () => {
    configured.mockResolvedValue(false);
    expect(await refusal(reconcileMessage(String(new Types.ObjectId())))).toEqual({
      code: 'BAD_REQUEST',
      message: 'Add the AiSensy Project ID and Project API Key in the Tech portal to read delivery from AiSensy',
    });
  });

  it('refuses a message that is not in the log, or that AiSensy never took', async () => {
    expect(await refusal(reconcileMessage(String(new Types.ObjectId())))).toEqual({ code: 'NOT_FOUND', message: 'That message is not in the log' });
    const failed = await sent({ status: 'FAILED' });
    const unsent = await sent({ submitted_message_id: '' });
    const refusals = await Promise.all([failed, unsent].map((row) => refusal(reconcileMessage(String(row._id)))));
    for (const refused of refusals) expect(refused).toEqual({ code: 'BAD_USER_INPUT', message: 'AiSensy never accepted this message, so it has nothing to report about it' });
  });
});

describe('dueFilter', () => {
  it('picks the waiting messages due a question: not too new, not past UNKNOWN, rechecked sooner while young', async () => {
    const due = {
      fresh: await sent({ created_at: ago(30 * MINUTE) }),
      youngCheckedLongAgo: await sent({ created_at: ago(2 * HOUR), last_checked_at: ago(20 * MINUTE) }),
      oldNeverChecked: await sent({ created_at: ago(10 * HOUR) }),
      oldCheckedLongAgo: await sent({ created_at: ago(10 * HOUR), last_checked_at: ago(2 * HOUR) }),
    };
    const notDue = {
      tooNew: await sent({ created_at: ago(5 * MINUTE) }),
      pastUnknown: await sent({ created_at: ago(73 * HOUR) }),
      youngJustChecked: await sent({ created_at: ago(2 * HOUR), last_checked_at: ago(10 * MINUTE) }),
      oldCheckedRecently: await sent({ created_at: ago(10 * HOUR), last_checked_at: ago(30 * MINUTE) }),
      delivered: await sent({ delivered_at: ago(MINUTE) }),
      failed: await sent({ failed_at: ago(MINUTE) }),
      expired: await sent({ expired_at: ago(MINUTE) }),
      refused: await sent({ status: 'FAILED' }),
      noId: await sent({ submitted_message_id: '' }),
    };
    const found = await WaMessageLogModel.find(dueFilter(NOW)).lean<IWaMessageLog[]>();
    expect(found.map((row) => String(row._id)).sort()).toEqual(Object.values(due).map((row) => String(row._id)).sort());
    expect(Object.keys(notDue)).toHaveLength(9);
  });
});

describe('reconcileDue', () => {
  it('does nothing while the Project API is not set up', async () => {
    configured.mockResolvedValue(false);
    await sent();
    expect(await reconcileDue(NOW)).toBe(0);
    expect(campaigns).not.toHaveBeenCalled();
  });

  it('asks about the messages due and says how many', async () => {
    const row = await sent();
    await sent({ delivered_at: ago(MINUTE) });
    expect(await reconcileDue(NOW)).toBe(1);
    expect((await rowNow(row._id)).last_checked_at).toEqual(NOW);
  });

  it('logs a sweep that could not even list the campaigns, and still says how many it meant to ask', async () => {
    await sent();
    const failure = new Error('AiSensy down');
    campaigns.mockRejectedValue(failure);
    expect(await reconcileDue(NOW)).toBe(1);
    expect(logs.server.warn).toHaveBeenCalledWith('whatsapp', 'reconcileDue', { error: failure, rows: 1 });
  });

  it('uses the real clock when not told the time', async () => {
    expect(await reconcileDue()).toBe(0);
  });
});
