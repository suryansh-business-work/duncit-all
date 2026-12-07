/**
 * Report a Problem's Slack hand-off. What matters: a saved report is announced
 * as SUPPORT_REPORTED_PROBLEM with its own page link and reporter details, the
 * outcome is written to the row (switched off / not connected / sent / failed)
 * and the report is always saved; the deprecated slackSettings / updateSlack
 * now read and write the shared Slack alert route (on = a channel is picked,
 * switching off clears the channel).
 */
const notifySlackAlert = jest.fn();
const settings = jest.fn();
const update = jest.fn();
const warn = jest.fn();
const configFindOneAndUpdate = jest.fn();
const feedbackCreate = jest.fn();
const userLean = jest.fn();

jest.mock('@observability/log', () => ({ logs: { server: { warn: (...a: unknown[]) => warn(...a) } } }));
jest.mock('@utils/table-query', () => ({ runTableQuery: jest.fn() }));
jest.mock('@modules/access/user/user.model', () => ({
  UserModel: { findById: () => ({ select: () => ({ lean: () => userLean() }) }) },
}));
jest.mock('../../feedback.model', () => ({
  DEFAULT_CATEGORIES: [],
  FeedbackReportModel: { create: (a: unknown) => feedbackCreate(a) },
  ReportProblemConfigModel: { findOneAndUpdate: (...a: unknown[]) => configFindOneAndUpdate(...a) },
  nextReportNo: async () => 'RP-0042',
}));
jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({
  notifySlackAlert: (n: unknown) => notifySlackAlert(n),
}));
jest.mock('@modules/platform/slack/alerts/slackAlert.service', () => ({
  slackAlertService: {
    settings: (p: string) => settings(p),
    update: (...a: unknown[]) => update(...a),
  },
}));

import { feedbackService } from '../../feedback.service';

const USER_ID = '64b7f0c2a1b2c3d4e5f6a7b8';
const SLACK_OFF = 'Slack announcements are switched off for Report a Problem';
const F = (key: string) => `email.slackAlert.field.${key}`;

function makeDoc(fields: Record<string, unknown>) {
  const now = new Date('2026-12-07T10:00:00.000Z');
  const doc: Record<string, unknown> = { _id: 'doc1', status: 'NEW', created_at: now, updated_at: now, ...fields };
  doc.save = jest.fn(async () => doc);
  return doc;
}

const submit = (input: Record<string, unknown> = {}) =>
  feedbackService.submit(
    { id: USER_ID, email: 'asha@x.com' },
    { category: 'BUG', message: 'Checkout crashes', platform: 'android', app_version: '3.2.1', source_screen: 'Checkout', ...input }
  );

beforeEach(() => {
  jest.clearAllMocks();
  configFindOneAndUpdate.mockResolvedValue({ message_min_length: 5, max_media: 3 });
  userLean.mockResolvedValue({
    profile: { first_name: 'Asha', last_name: 'K' },
    auth: { phone: { number: '9000000001', extension: '+91' } },
  });
  feedbackCreate.mockImplementation(async (fields: Record<string, unknown>) => makeDoc(fields));
});

describe('feedbackService.submit Slack announcement', () => {
  it('announces the saved report with its page link and reporter details, and stores the sent ts', async () => {
    notifySlackAlert.mockResolvedValue({ attempted: true, ts: '171.1', channel: 'C1' });
    const pub = await submit();
    expect(notifySlackAlert).toHaveBeenCalledWith({
      event: 'SUPPORT_REPORTED_PROBLEM',
      entityId: 'doc1',
      reference: 'RP-0042',
      path: '/reported-problems/doc1',
      summary: 'Checkout crashes',
      fields: [
        { label: F('user'), value: 'Asha K' },
        { label: F('email'), value: 'asha@x.com' },
        { label: F('phone'), value: '+91 9000000001' },
        { label: F('category'), value: 'BUG' },
        { label: F('platform'), value: 'android 3.2.1' },
        { label: F('source'), value: 'Checkout' },
      ],
    });
    expect(pub.slack_ts).toBe('171.1');
    expect(pub.slack_error).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('shows the platform alone when the app version is blank', async () => {
    notifySlackAlert.mockResolvedValue({ attempted: true, ts: '1' });
    await submit({ app_version: '' });
    expect(notifySlackAlert.mock.calls[0][0].fields[4]).toEqual({ label: F('platform'), value: 'android' });
  });

  it('records the switched-off reason when no channel is picked', async () => {
    notifySlackAlert.mockResolvedValue({ attempted: false });
    const pub = await submit();
    expect(pub.slack_error).toBe(SLACK_OFF);
    expect(pub.slack_ts).toBeNull();
  });

  it('records the error when the announcement could not even be attempted', async () => {
    notifySlackAlert.mockResolvedValue({ attempted: false, error: 'route lookup failed' });
    const pub = await submit();
    expect(pub.slack_error).toBe('route lookup failed');
  });

  it('records a failed post on the row, logs it, and still saves the report', async () => {
    notifySlackAlert.mockResolvedValue({ attempted: true, error: 'channel_not_found' });
    const pub = await submit();
    expect(pub.slack_ts).toBeNull();
    expect(pub.slack_error).toBe('channel_not_found');
    expect(pub.report_no).toBe('RP-0042');
    expect(warn).toHaveBeenCalledWith('feedback.service', 'submit', expect.objectContaining({ report_no: 'RP-0042' }));
    const doc = await feedbackCreate.mock.results[0].value;
    expect(doc.save).toHaveBeenCalledTimes(1);
  });
});

describe('feedbackService deprecated Slack settings', () => {
  const shared = (routes: unknown[]) => ({
    slack_configured: true,
    channels: [{ id: 'C0123ABCD', name: 'support' }],
    error: '',
    routes,
  });

  it('reads the shared route: on when a channel is picked', async () => {
    settings.mockResolvedValue(
      shared([
        { event: 'SUPPORT_TICKET', channel_id: 'COTHER', channel_name: 'tickets' },
        { event: 'SUPPORT_REPORTED_PROBLEM', channel_id: 'C0123ABCD', channel_name: 'support' },
      ])
    );
    await expect(feedbackService.slackSettings()).resolves.toEqual({
      enabled: true,
      channel_id: 'C0123ABCD',
      channel_name: 'support',
      slack_configured: true,
      channels: [{ id: 'C0123ABCD', name: 'support' }],
      error: '',
    });
    expect(settings).toHaveBeenCalledWith('SUPPORT');
  });

  it('reads off with empty channel when the route is missing', async () => {
    settings.mockResolvedValue({ ...shared([]), slack_configured: false, channels: [], error: 'not connected' });
    await expect(feedbackService.slackSettings()).resolves.toEqual({
      enabled: false,
      channel_id: '',
      channel_name: '',
      slack_configured: false,
      channels: [],
      error: 'not connected',
    });
  });

  it('reads off when the route exists without a channel', async () => {
    settings.mockResolvedValue(shared([{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: '' }]));
    const out = await feedbackService.slackSettings();
    expect(out.enabled).toBe(false);
    expect(out.channel_id).toBe('');
    expect(out.channel_name).toBe('');
  });

  it('writes the trimmed new channel to the shared route with the actor', async () => {
    settings.mockResolvedValue(shared([{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: 'COLD', channel_name: 'old' }]));
    await feedbackService.updateSlack({ enabled: true, channel_id: '  C0123ABCD ' }, 'admin1');
    expect(update).toHaveBeenCalledWith('SUPPORT', [{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: 'C0123ABCD' }], 'admin1');
    expect(settings).toHaveBeenCalledTimes(2);
  });

  it('keeps the current channel when none is sent, defaulting the actor to null', async () => {
    settings.mockResolvedValue(shared([{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: 'COLD' }]));
    await feedbackService.updateSlack({ enabled: null });
    expect(update).toHaveBeenCalledWith('SUPPORT', [{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: 'COLD' }], null);
  });

  it('clears the channel when switched off, even if a channel is sent', async () => {
    settings.mockResolvedValue(shared([{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: 'COLD' }]));
    await feedbackService.updateSlack({ enabled: false, channel_id: 'C0123ABCD' }, 'admin1');
    expect(update).toHaveBeenCalledWith('SUPPORT', [{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: '' }], 'admin1');
  });

  it('tolerates a missing input object', async () => {
    settings.mockResolvedValue(shared([{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: 'COLD' }]));
    await feedbackService.updateSlack(undefined as unknown as Parameters<typeof feedbackService.updateSlack>[0]);
    expect(update).toHaveBeenCalledWith('SUPPORT', [{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: 'COLD' }], null);
  });
});
