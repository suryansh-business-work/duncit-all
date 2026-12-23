/**
 * slackAlertService: one console's alert routes and the channels to pick from,
 * the first read carrying Reported Problems over from its old settings card,
 * saving routes only to channels the bot can see, test posts, and the delivery
 * log table and summary. Mongo models, Slack and the notifier are mocked.
 */
jest.mock('@utils/table-query', () => ({ runTableQuery: jest.fn() }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/platform/analytics/mail/analyticsMail.copy', () => ({
  reportCopy: jest.fn(async () => ({ locale: 'en', t: (key: string) => `t(${key})` })),
}));
jest.mock('@modules/support/feedback/feedback.model', () => ({ ReportProblemConfigModel: { findOne: jest.fn() } }));
jest.mock('../../../slack.gateway', () => ({ isSlackConfigured: jest.fn(), listChannels: jest.fn() }));
jest.mock('../../slackAlert.notify', () => ({ notifySlackAlert: jest.fn() }));
jest.mock('../../slackAlert.model', () => ({
  SlackAlertRouteModel: { exists: jest.fn(), updateOne: jest.fn(), find: jest.fn(), bulkWrite: jest.fn() },
  SlackAlertLogModel: { aggregate: jest.fn() },
}));

import { GraphQLError } from 'graphql';
import { runTableQuery } from '@utils/table-query';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { ReportProblemConfigModel } from '@modules/support/feedback/feedback.model';
import { isSlackConfigured, listChannels } from '../../../slack.gateway';
import { notifySlackAlert } from '../../slackAlert.notify';
import { SlackAlertLogModel, SlackAlertRouteModel } from '../../slackAlert.model';
import { eventsOf } from '../../slackAlert.events';
import { slackAlertService } from '../../slackAlert.service';

const m = <T>(fn: T) => fn as unknown as jest.Mock;

const CH = (id: string, name: string) => ({ id, name, is_private: false, is_member: true, num_members: 1, topic: '' });
const OPS = CH('C0123ABCD', 'ops');
const MONEY = CH('C7777777', 'money');

/** Model.find(...).select(...).lean() → rows */
const routesAre = (rows: unknown[]) => {
  const lean = jest.fn().mockResolvedValue(rows);
  m(SlackAlertRouteModel.find).mockReturnValue({ select: jest.fn(() => ({ lean })) });
};
const legacyIs = (doc: unknown) => {
  const lean = jest.fn().mockResolvedValue(doc);
  const select = jest.fn(() => ({ lean }));
  m(ReportProblemConfigModel.findOne).mockReturnValue({ select });
  return select;
};
const envIs = (values: Record<string, string>) => m(getRuntimeEnvValue).mockImplementation(async (key: string) => values[key] ?? '');

const rejection = async (p: Promise<unknown>): Promise<GraphQLError> => {
  const err = await p.then(
    () => {
      throw new Error('expected a rejection');
    },
    (error) => error
  );
  expect(err).toBeInstanceOf(GraphQLError);
  return err as GraphQLError;
};
const badInput = async (p: Promise<unknown>) => {
  const err = await rejection(p);
  expect(err.extensions.code).toBe('BAD_USER_INPUT');
  return err.message;
};

beforeEach(() => {
  jest.clearAllMocks();
  m(isSlackConfigured).mockResolvedValue(true);
  m(listChannels).mockResolvedValue([OPS, MONEY]);
  m(SlackAlertRouteModel.exists).mockResolvedValue({ _id: 'r' });
  routesAre([]);
  envIs({});
  legacyIs(null);
});

describe('settings', () => {
  it('lists every event of the portal with its channel, live name first, then the saved name', async () => {
    routesAre([
      { event: 'FINANCE_WITHDRAWAL_REQUESTED', channel_id: 'C0123ABCD', channel_name: 'old-ops', updated_at: '2026-12-01T00:00:00.000Z' },
      { event: 'FINANCE_EXPENSE_CLAIM', channel_id: 'C5555555', channel_name: 'gone' },
      { event: 'FINANCE_REFUND_STUCK', channel_id: 'C4444444' },
    ]);
    const out = await slackAlertService.settings('FINANCE');
    expect(out).toMatchObject({ portal: 'FINANCE', slack_configured: true, error: '', channels: [OPS, MONEY] });
    expect(out.routes.map((r) => r.event)).toEqual(eventsOf('FINANCE'));
    const by = new Map(out.routes.map((r) => [r.event, r]));
    expect(by.get('FINANCE_WITHDRAWAL_REQUESTED')).toEqual({
      event: 'FINANCE_WITHDRAWAL_REQUESTED',
      channel_id: 'C0123ABCD',
      channel_name: 'ops',
      updated_at: '2026-12-01T00:00:00.000Z',
    });
    // A channel the bot no longer sees still shows by its saved name.
    expect(by.get('FINANCE_EXPENSE_CLAIM')).toMatchObject({ channel_name: 'gone', updated_at: null });
    expect(by.get('FINANCE_REFUND_STUCK')).toMatchObject({ channel_id: 'C4444444', channel_name: '' });
    expect(by.get('FINANCE_PAYROLL_APPROVED')).toEqual({ event: 'FINANCE_PAYROLL_APPROVED', channel_id: '', channel_name: '', updated_at: null });
    expect(SlackAlertRouteModel.find).toHaveBeenCalledWith({ portal: 'FINANCE' });
    // Finance has no legacy route to carry over.
    expect(SlackAlertRouteModel.exists).not.toHaveBeenCalled();
  });

  it('still returns the routes when Slack is not connected', async () => {
    m(isSlackConfigured).mockResolvedValue(false);
    const out = await slackAlertService.settings('FINANCE');
    expect(out).toMatchObject({ slack_configured: false, channels: [], error: '' });
    expect(out.routes).toHaveLength(eventsOf('FINANCE').length);
    expect(listChannels).not.toHaveBeenCalled();
  });

  it.each([
    [new Error('missing_scope'), 'missing_scope'],
    ['timeout', 'timeout'],
  ])('reports why channels could not be read (%p)', async (thrown, message) => {
    m(listChannels).mockRejectedValue(thrown);
    await expect(slackAlertService.settings('SUPPORT')).resolves.toMatchObject({ slack_configured: true, channels: [], error: message });
  });

  describe('carrying Reported Problems over from the old card', () => {
    beforeEach(() => m(SlackAlertRouteModel.exists).mockResolvedValue(null));

    const seeded = () => m(SlackAlertRouteModel.updateOne).mock.calls[0];

    it('does not touch an existing route', async () => {
      m(SlackAlertRouteModel.exists).mockResolvedValue({ _id: 'r' });
      await slackAlertService.settings('SUPPORT');
      expect(SlackAlertRouteModel.exists).toHaveBeenCalledWith({ event: 'SUPPORT_REPORTED_PROBLEM' });
      expect(SlackAlertRouteModel.updateOne).not.toHaveBeenCalled();
    });

    it('uses the channel picked on the old card, inserting only if still absent', async () => {
      const select = legacyIs({ slack_enabled: true, slack_channel_id: 'C1111111' });
      envIs({ SLACK_FEEDBACK_CHANNEL: 'C2222222' });
      await slackAlertService.settings('SUPPORT');
      expect(ReportProblemConfigModel.findOne).toHaveBeenCalledWith({ singleton_key: 'report_problem' });
      expect(select).toHaveBeenCalledWith('slack_enabled slack_channel_id');
      expect(seeded()).toEqual([
        { event: 'SUPPORT_REPORTED_PROBLEM' },
        { $setOnInsert: { event: 'SUPPORT_REPORTED_PROBLEM', portal: 'SUPPORT', channel_id: 'C1111111', channel_name: '' } },
        { upsert: true },
      ]);
    });

    it('seeds an empty channel when the old card had Slack switched off', async () => {
      legacyIs({ slack_enabled: false, slack_channel_id: 'C1111111' });
      envIs({ SLACK_FEEDBACK_CHANNEL: 'C2222222' });
      await slackAlertService.settings('SUPPORT');
      expect(seeded()[1].$setOnInsert.channel_id).toBe('');
      expect(getRuntimeEnvValue).not.toHaveBeenCalled();
    });

    it('falls back to the feedback channel env, then the default channel env, then nothing', async () => {
      envIs({ SLACK_FEEDBACK_CHANNEL: 'C2222222', SLACK_DEFAULT_CHANNEL: 'C3333333' });
      await slackAlertService.settings('SUPPORT');
      expect(seeded()[1].$setOnInsert.channel_id).toBe('C2222222');

      jest.clearAllMocks();
      routesAre([]);
      legacyIs({ slack_enabled: true, slack_channel_id: '' });
      envIs({ SLACK_DEFAULT_CHANNEL: 'C3333333' });
      await slackAlertService.settings('SUPPORT');
      expect(seeded()[1].$setOnInsert.channel_id).toBe('C3333333');

      jest.clearAllMocks();
      routesAre([]);
      legacyIs(null);
      envIs({});
      await slackAlertService.settings('SUPPORT');
      expect(seeded()[1].$setOnInsert.channel_id).toBe('');
    });
  });
});

describe('update', () => {
  it('saves every row in one bulk upsert with the live channel names and the actor, then returns the settings', async () => {
    const out = await slackAlertService.update(
      'FINANCE',
      [
        { event: ' FINANCE_WITHDRAWAL_REQUESTED ', channel_id: ' C0123ABCD ' },
        { event: 'FINANCE_EXPENSE_CLAIM', channel_id: null },
      ],
      'admin-1'
    );
    expect(SlackAlertRouteModel.bulkWrite).toHaveBeenCalledWith([
      {
        updateOne: {
          filter: { event: 'FINANCE_WITHDRAWAL_REQUESTED' },
          update: { $set: { portal: 'FINANCE', channel_id: 'C0123ABCD', channel_name: 'ops', updated_by: 'admin-1' } },
          upsert: true,
        },
      },
      {
        updateOne: {
          filter: { event: 'FINANCE_EXPENSE_CLAIM' },
          update: { $set: { portal: 'FINANCE', channel_id: '', channel_name: '', updated_by: 'admin-1' } },
          upsert: true,
        },
      },
    ]);
    expect(out.portal).toBe('FINANCE');
  });

  it('turns events off without reading Slack at all', async () => {
    m(isSlackConfigured).mockResolvedValue(false);
    await slackAlertService.update('SUPPORT', [{ event: 'SUPPORT_SOS', channel_id: '' }], null);
    expect(m(SlackAlertRouteModel.bulkWrite).mock.calls[0][0][0].updateOne.update.$set).toEqual({
      portal: 'SUPPORT',
      channel_id: '',
      channel_name: '',
      updated_by: null,
    });
  });

  it.each([[[]], [null], ['nope']])('refuses %j as no events', async (input) => {
    expect(await badInput(slackAlertService.update('SUPPORT', input as never, 'a'))).toBe('Pick at least one event to save.');
  });

  it.each([['FINANCE_EXPENSE_CLAIM'], ['NOT_AN_EVENT'], [undefined]])('refuses %j for the Support console', async (event) => {
    expect(await badInput(slackAlertService.update('SUPPORT', [{ event: event as string }], 'a'))).toMatch(
      /is not one of this console's Slack alerts\.$/
    );
    expect(SlackAlertRouteModel.bulkWrite).not.toHaveBeenCalled();
  });

  it('refuses a null row', async () => {
    expect(await badInput(slackAlertService.update('SUPPORT', [null as never], 'a'))).toBe(`"" is not one of this console's Slack alerts.`);
    expect(SlackAlertRouteModel.bulkWrite).not.toHaveBeenCalled();
  });

  it.each([['D0123ABCD'], ['C12'], ['ops']])('refuses the channel id %j', async (channel_id) => {
    expect(await badInput(slackAlertService.update('SUPPORT', [{ event: 'SUPPORT_SOS', channel_id }], 'a'))).toBe(
      'A Slack channel ID looks like C0123ABCD.'
    );
  });

  it('refuses the same event twice', async () => {
    expect(
      await badInput(
        slackAlertService.update('SUPPORT', [{ event: 'SUPPORT_SOS', channel_id: 'C0123ABCD' }, { event: 'SUPPORT_SOS', channel_id: '' }], 'a')
      )
    ).toBe('Each event can be saved only once.');
  });

  it('refuses a channel pick while Slack is not connected', async () => {
    m(isSlackConfigured).mockResolvedValue(false);
    expect(await badInput(slackAlertService.update('SUPPORT', [{ event: 'SUPPORT_SOS', channel_id: 'C0123ABCD' }], 'a'))).toContain(
      'Connect Slack first'
    );
  });

  it('refuses a channel pick when the channels cannot be read', async () => {
    m(listChannels).mockRejectedValue(new Error('ratelimited'));
    expect(await badInput(slackAlertService.update('SUPPORT', [{ event: 'SUPPORT_SOS', channel_id: 'C0123ABCD' }], 'a'))).toBe(
      'Slack channels could not be read: ratelimited'
    );
  });

  it('refuses a well-formed channel the bot cannot see', async () => {
    expect(await badInput(slackAlertService.update('SUPPORT', [{ event: 'SUPPORT_SOS', channel_id: 'C9999999' }], 'a'))).toBe(
      'Pick a channel the Duncit Slack bot can see.'
    );
    expect(SlackAlertRouteModel.bulkWrite).not.toHaveBeenCalled();
  });
});

describe('sendTest', () => {
  it('posts a sample to the event’s sample page in the reader’s words', async () => {
    m(notifySlackAlert).mockResolvedValue({ attempted: true, channel: 'C0123ABCD', ts: '1.2' });
    await expect(slackAlertService.sendTest('FINANCE', 'FINANCE_PAYROLL_APPROVED')).resolves.toEqual({ ok: true, channel: 'C0123ABCD', ts: '1.2' });
    expect(notifySlackAlert).toHaveBeenCalledWith({
      event: 'FINANCE_PAYROLL_APPROVED',
      entityId: '',
      reference: 't(email.slackAlert.testReference)',
      path: '/payroll',
      summary: 't(email.slackAlert.testSummary)',
      fields: [],
    });
  });

  it('answers blanks when Slack omits channel and ts', async () => {
    m(notifySlackAlert).mockResolvedValue({ attempted: true });
    await expect(slackAlertService.sendTest('SUPPORT', 'SUPPORT_SOS')).resolves.toEqual({ ok: true, channel: '', ts: '' });
  });

  it.each([['FINANCE_EXPENSE_CLAIM'], ['NOPE']])('refuses %j for Support', async (event) => {
    await badInput(slackAlertService.sendTest('SUPPORT', event));
    expect(notifySlackAlert).not.toHaveBeenCalled();
  });

  it('asks for a channel first when nothing was tried', async () => {
    m(notifySlackAlert).mockResolvedValue({ attempted: false });
    expect(await badInput(slackAlertService.sendTest('SUPPORT', 'SUPPORT_SOS'))).toBe('Pick and save a channel for this event first.');
  });

  it('passes a Slack failure through as BAD_GATEWAY', async () => {
    m(notifySlackAlert).mockResolvedValue({ attempted: true, error: 'not_in_channel' });
    const err = await rejection(slackAlertService.sendTest('SUPPORT', 'SUPPORT_SOS'));
    expect(err.message).toBe('not_in_channel');
    expect(err.extensions.code).toBe('BAD_GATEWAY');
  });
});

describe('logs', () => {
  it('runs the table query over every log and maps the rows', async () => {
    const created = new Date('2026-12-07T10:00:00.000Z');
    m(runTableQuery).mockResolvedValue({
      docs: [
        {
          _id: { toString: () => 'log-1' },
          event: 'SUPPORT_SOS',
          portal: 'SUPPORT',
          status: 'FAILED',
          channel_id: 'C0123ABCD',
          channel_name: 'ops',
          ts: '',
          permalink: '',
          error: 'not_in_channel',
          entity_id: 'sos-1',
          reference: 'SOS-1',
          title: 'SOS',
          summary: 'help',
          link_url: 'https://support.duncit.com/sos',
          created_at: created,
        },
      ],
      total: 1,
      page: 2,
      page_size: 25,
    });
    const query = { page: 2, page_size: 25 };
    const out = await slackAlertService.logs(query as never);
    expect(runTableQuery).toHaveBeenCalledWith(
      SlackAlertLogModel,
      {},
      query,
      expect.objectContaining({ defaultSort: { created_at: -1 }, searchFields: expect.arrayContaining(['reference', 'error']) })
    );
    expect(out).toEqual({
      rows: [
        {
          id: 'log-1',
          event: 'SUPPORT_SOS',
          portal: 'SUPPORT',
          status: 'FAILED',
          channel_id: 'C0123ABCD',
          channel_name: 'ops',
          ts: '',
          permalink: '',
          error: 'not_in_channel',
          entity_id: 'sos-1',
          reference: 'SOS-1',
          title: 'SOS',
          summary: 'help',
          link_url: 'https://support.duncit.com/sos',
          created_at: '2026-12-07T10:00:00.000Z',
        },
      ],
      total: 1,
      page: 2,
      page_size: 25,
    });
  });
});

describe('logSummary', () => {
  it('adds the counts up by status and by console', async () => {
    m(SlackAlertLogModel.aggregate).mockResolvedValue([
      { _id: { portal: 'SUPPORT', status: 'SENT' }, count: 5 },
      { _id: { portal: 'SUPPORT', status: 'FAILED' }, count: 1 },
      { _id: { portal: 'FINANCE', status: 'SENT' }, count: 3 },
      { _id: { portal: 'ONBOARDING', status: 'SENT' }, count: 2 },
      { _id: { portal: 'ONBOARDING', status: 'FAILED' }, count: 1 },
      { _id: { portal: 'VENUES', status: 'SENT' }, count: 4 },
      { _id: { portal: 'VENUES', status: 'FAILED' }, count: 2 },
    ]);
    await expect(slackAlertService.logSummary()).resolves.toEqual({ total: 18, sent: 14, failed: 4, support: 6, finance: 3, onboarding: 3, venues: 6 });
  });

  it('is all zeros with no logs', async () => {
    m(SlackAlertLogModel.aggregate).mockResolvedValue([]);
    await expect(slackAlertService.logSummary()).resolves.toEqual({ total: 0, sent: 0, failed: 0, support: 0, finance: 0, onboarding: 0, venues: 0 });
  });
});
