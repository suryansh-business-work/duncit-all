/**
 * notifySlackAlert announces a SAVED record on its event's channel and logs the
 * try. What matters: it never throws (a Slack outage must not fail a ticket or
 * a withdrawal), it stays silent and unlogged when the event is off or Slack is
 * not connected, `once` dedupes against a SENT log, link previews are off, and
 * each outcome lands in the log with what staff need to chase it.
 */
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@utils/app-time', () => ({ appDateTime: jest.fn(() => '7 Dec 2026, 1:30 pm') }));
jest.mock('@modules/platform/portalMode/portalMode.links', () => ({ consoleUrl: jest.fn() }));
jest.mock('@modules/platform/analytics/mail/analyticsMail.copy', () => ({
  reportCopy: jest.fn(async () => ({ locale: 'en', t: (key: string) => key })),
}));
jest.mock('../../../slack.gateway', () => ({ isSlackConfigured: jest.fn(), postMessage: jest.fn() }));
jest.mock('../../../slack.admin.gateway', () => ({ messagePermalink: jest.fn() }));
jest.mock('../../slackAlert.model', () => ({
  SlackAlertRouteModel: { findOne: jest.fn() },
  SlackAlertLogModel: { exists: jest.fn(), create: jest.fn() },
}));

import { logs } from '@observability/log';
import { appDateTime } from '@utils/app-time';
import { consoleUrl } from '@modules/platform/portalMode/portalMode.links';
import { isSlackConfigured, postMessage } from '../../../slack.gateway';
import { messagePermalink } from '../../../slack.admin.gateway';
import { SlackAlertLogModel, SlackAlertRouteModel } from '../../slackAlert.model';
import { alertLink, notifySlackAlert, queueSlackAlert, routeFor, type SlackAlertNotice } from '../../slackAlert.notify';

const m = <T>(fn: T) => fn as unknown as jest.Mock;
const warn = m(logs.server.warn);

/** findOne(...).select(...).lean() resolving to `route`. */
const routeIs = (route: unknown) => {
  const lean = jest.fn().mockResolvedValue(route);
  const select = jest.fn(() => ({ lean }));
  m(SlackAlertRouteModel.findOne).mockReturnValue({ select });
  return select;
};

const ROUTE = { channel_id: 'C0123ABCD', channel_name: 'support-alerts' };
const notice = (over: Partial<SlackAlertNotice> = {}): SlackAlertNotice => ({
  event: 'SUPPORT_TICKET',
  entityId: 'ticket-1',
  reference: 'ST-1',
  path: '/tickets/ticket-1',
  summary: 'App crashes',
  fields: [{ label: 'email.slackAlert.field.user', value: 'Riya' }],
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  m(consoleUrl).mockImplementation((key: string, path: string) => `https://${key}.duncit.com${path}`);
  routeIs(ROUTE);
  m(isSlackConfigured).mockResolvedValue(true);
  m(SlackAlertLogModel.exists).mockResolvedValue(null);
  m(SlackAlertLogModel.create).mockResolvedValue({});
  m(postMessage).mockResolvedValue({ ok: true, channel: 'C0123ABCD', ts: '1723545600.001200' });
  m(messagePermalink).mockResolvedValue('https://duncit.slack.com/archives/C0123ABCD/p1');
});

describe('alertLink', () => {
  it('links a Support event into the support console', () => {
    expect(alertLink({ event: 'SUPPORT_SOS', path: '/sos/1' })).toBe('https://support.duncit.com/sos/1');
    expect(consoleUrl).toHaveBeenCalledWith('support', '/sos/1');
  });

  it('links a Finance event into the finance console, appending the query', () => {
    const link = alertLink({ event: 'FINANCE_WITHDRAWAL_FAILED', path: '/withdrawals/logs', query: { id: 'w 1', tab: 'failed' } });
    expect(consoleUrl).toHaveBeenCalledWith('finance', '/withdrawals/logs');
    expect(link).toBe('https://finance.duncit.com/withdrawals/logs?id=w+1&tab=failed');
  });

  it('links an Onboarding survey event into the onboarding console', () => {
    alertLink({ event: 'ONBOARDING_EXTERNAL_SURVEY_RESPONSE', path: '/surveys/external/s1/responses', query: { response: 'r1' } });
    expect(consoleUrl).toHaveBeenCalledWith('onboarding', '/surveys/external/s1/responses');
  });

  it('links a Venues plan request into the venues console', () => {
    alertLink({ event: 'VENUES_PLAN_REQUEST', path: '/plan-requests' });
    expect(consoleUrl).toHaveBeenCalledWith('venues', '/plan-requests');
  });

  it('falls back to the bare path when the console is not registered', () => {
    m(consoleUrl).mockReturnValue(null);
    expect(alertLink({ event: 'SUPPORT_TICKET', path: '/tickets/1', query: { a: 'b' } })).toBe('/tickets/1');
  });
});

describe('routeFor', () => {
  it('returns the saved route, reading only the channel fields', async () => {
    const select = routeIs(ROUTE);
    await expect(routeFor('SUPPORT_TICKET')).resolves.toEqual(ROUTE);
    expect(SlackAlertRouteModel.findOne).toHaveBeenCalledWith({ event: 'SUPPORT_TICKET' });
    expect(select).toHaveBeenCalledWith('channel_id channel_name');
  });

  it.each([[null], [{ channel_id: '', channel_name: 'old' }]])('treats %j as not announced', async (route) => {
    routeIs(route);
    await expect(routeFor('SUPPORT_TICKET')).resolves.toBeNull();
  });
});

describe('notifySlackAlert — nothing tried', () => {
  it('does nothing when no channel is picked', async () => {
    routeIs(null);
    await expect(notifySlackAlert(notice())).resolves.toEqual({ attempted: false });
    expect(isSlackConfigured).not.toHaveBeenCalled();
    expect(postMessage).not.toHaveBeenCalled();
    expect(SlackAlertLogModel.create).not.toHaveBeenCalled();
  });

  it('does nothing when Slack is not connected', async () => {
    m(isSlackConfigured).mockResolvedValue(false);
    await expect(notifySlackAlert(notice())).resolves.toEqual({ attempted: false });
    expect(postMessage).not.toHaveBeenCalled();
    expect(SlackAlertLogModel.create).not.toHaveBeenCalled();
  });

  it('skips a `once` alert that was already SENT for this record', async () => {
    m(SlackAlertLogModel.exists).mockResolvedValue({ _id: 'log-1' });
    await expect(notifySlackAlert(notice({ once: true }))).resolves.toEqual({ attempted: false });
    expect(SlackAlertLogModel.exists).toHaveBeenCalledWith({ event: 'SUPPORT_TICKET', entity_id: 'ticket-1', status: 'SENT' });
    expect(postMessage).not.toHaveBeenCalled();
  });
});

describe('notifySlackAlert — sent', () => {
  it('posts with previews off, fetches the permalink and logs SENT', async () => {
    const at = new Date('2026-12-07T08:00:00Z');
    const out = await notifySlackAlert(notice({ at, query: { focus: '1' } }));
    expect(out).toEqual({ attempted: true, ts: '1723545600.001200', channel: 'C0123ABCD' });
    expect(appDateTime).toHaveBeenCalledWith(at);

    const post = m(postMessage).mock.calls[0][0];
    expect(post).toMatchObject({ channel: 'C0123ABCD', unfurl_links: false, unfurl_media: false });
    expect(post.text).toContain('https://support.duncit.com/tickets/ticket-1?focus=1');
    expect(Array.isArray(post.blocks)).toBe(true);
    expect(messagePermalink).toHaveBeenCalledWith('C0123ABCD', '1723545600.001200');

    expect(SlackAlertLogModel.create).toHaveBeenCalledWith({
      event: 'SUPPORT_TICKET',
      portal: 'SUPPORT',
      channel_id: 'C0123ABCD',
      channel_name: 'support-alerts',
      entity_id: 'ticket-1',
      reference: 'ST-1',
      title: 'email.slackAlert.event.SUPPORT_TICKET',
      summary: 'App crashes',
      link_url: 'https://support.duncit.com/tickets/ticket-1?focus=1',
      status: 'SENT',
      ts: '1723545600.001200',
      permalink: 'https://duncit.slack.com/archives/C0123ABCD/p1',
    });
  });

  it('posts a `once` alert the first time, stamped now when no time is given', async () => {
    await notifySlackAlert(notice({ once: true, summary: null, fields: undefined }));
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(m(appDateTime).mock.calls[0][0]).toBeInstanceOf(Date);
    expect(SlackAlertLogModel.create).toHaveBeenCalledWith(expect.objectContaining({ summary: '', status: 'SENT' }));
  });

  it('caps the logged summary at 500 characters', async () => {
    await notifySlackAlert(notice({ summary: 'x'.repeat(800) }));
    expect(m(SlackAlertLogModel.create).mock.calls[0][0].summary).toHaveLength(500);
  });

  it('still logs SENT, with an empty permalink, when the link cannot be fetched', async () => {
    m(messagePermalink).mockRejectedValue(new Error('missing_scope'));
    await expect(notifySlackAlert(notice())).resolves.toMatchObject({ attempted: true, ts: '1723545600.001200' });
    expect(SlackAlertLogModel.create).toHaveBeenCalledWith(expect.objectContaining({ status: 'SENT', permalink: '' }));
    expect(warn).not.toHaveBeenCalled();
  });

  it('records the Finance portal for a Finance event', async () => {
    await notifySlackAlert(notice({ event: 'FINANCE_EXPENSE_CLAIM', path: '/employee-expenses' }));
    expect(SlackAlertLogModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ portal: 'FINANCE', link_url: 'https://finance.duncit.com/employee-expenses' })
    );
  });
});

describe('notifySlackAlert — failures never throw', () => {
  it('logs FAILED and warns when Slack refuses the post', async () => {
    m(postMessage).mockRejectedValue(new Error('Slack rejected chat.postMessage: not_in_channel.'));
    const out = await notifySlackAlert(notice());
    expect(out).toEqual({ attempted: true, error: 'Slack rejected chat.postMessage: not_in_channel.' });
    expect(SlackAlertLogModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'FAILED', error: 'Slack rejected chat.postMessage: not_in_channel.', channel_id: 'C0123ABCD' })
    );
    expect(warn).toHaveBeenCalledWith('slack-alert', 'SUPPORT_TICKET', {
      error: 'Slack rejected chat.postMessage: not_in_channel.',
      reference: 'ST-1',
    });
    expect(messagePermalink).not.toHaveBeenCalled();
  });

  it('stringifies a non-Error post failure', async () => {
    m(postMessage).mockRejectedValue('socket hang up');
    await expect(notifySlackAlert(notice())).resolves.toEqual({ attempted: true, error: 'socket hang up' });
  });

  it('returns not-attempted with the reason when the route lookup fails', async () => {
    m(SlackAlertRouteModel.findOne).mockImplementation(() => {
      throw new Error('db down');
    });
    await expect(notifySlackAlert(notice())).resolves.toEqual({ attempted: false, error: 'db down' });
    expect(warn).toHaveBeenCalledWith('slack-alert', 'notify', expect.objectContaining({ event: 'SUPPORT_TICKET', reference: 'ST-1' }));
  });

  it('returns not-attempted when even the FAILED log cannot be written', async () => {
    m(postMessage).mockRejectedValue(new Error('down'));
    m(SlackAlertLogModel.create).mockRejectedValue('write refused');
    await expect(notifySlackAlert(notice())).resolves.toEqual({ attempted: false, error: 'write refused' });
  });
});

describe('queueSlackAlert', () => {
  it('fires the alert without waiting', async () => {
    queueSlackAlert(notice());
    await new Promise((resolve) => setImmediate(resolve));
    expect(postMessage).toHaveBeenCalledTimes(1);
  });

  it('swallows a rejection so it never surfaces as an unhandled one', async () => {
    m(SlackAlertRouteModel.findOne).mockImplementation(() => {
      throw new Error('db down');
    });
    // The logger itself failing is the only way notifySlackAlert can reject.
    warn.mockImplementationOnce(() => {
      throw new Error('logger down');
    });
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    expect(() => queueSlackAlert(notice())).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));
    process.off('unhandledRejection', unhandled);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(unhandled).not.toHaveBeenCalled();
  });
});
