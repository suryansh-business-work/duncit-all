/**
 * Staff desk alerts. What matters for the refused-refund change: when Finance
 * has picked a channel for FINANCE_REFUND_REFUSED, a refused refund goes there
 * as the linked alert and NOT to the legacy desk channel; with no route (or no
 * refusedRefund on the alert) the legacy desk post is unchanged; and nothing is
 * posted when Slack is not connected. Managers are still mailed every time.
 */
const configured = jest.fn();
const send = jest.fn();
const routeFor = jest.fn();
const announceRefundRefused = jest.fn();
const getRuntimeEnvValue = jest.fn();
const sendEmail = jest.fn();
const lean = jest.fn();
const warn = jest.fn();

jest.mock('@observability/log', () => ({ logs: { server: { warn: (...a: unknown[]) => warn(...a) } } }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: (k: string) => getRuntimeEnvValue(k) }));
jest.mock('@modules/access/user/user.model', () => ({
  UserModel: { find: jest.fn(() => ({ select: () => ({ lean: () => lean() }) })) },
}));
jest.mock('@modules/platform/slack/slack.service', () => ({
  slackService: { configured: () => configured(), send: (a: unknown) => send(a) },
}));
jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({ routeFor: (e: string) => routeFor(e) }));
jest.mock('@modules/finance/finance/finance.slack', () => ({
  announceRefundRefused: (a: unknown) => announceRefundRefused(a),
}));
jest.mock('@services/email/email.service', () => ({ sendEmail: (a: unknown) => sendEmail(a) }));

import { UserModel } from '@modules/access/user/user.model';
import { alertStaff, type StaffAlert } from '../../staffAlert';

const refusedRefund = { entityId: 'o1', reference: 'ORD-1', path: '/orders/o1', amount: 250, reason: 'Gateway refused', name: 'Asha' };
const alert: StaffAlert = { desk: 'FINANCE', title: 'Refund refused ORD-1', lines: ['Amount 250', 'Reason: refused'], refusedRefund };

beforeEach(() => {
  jest.clearAllMocks();
  configured.mockResolvedValue(true);
  routeFor.mockResolvedValue(null);
  getRuntimeEnvValue.mockImplementation(async (k: string) => (k === 'SLACK_FINANCE_CHANNEL' ? 'C-FIN' : ''));
  lean.mockResolvedValue([]);
  send.mockResolvedValue(undefined);
  sendEmail.mockResolvedValue(undefined);
});

describe('alertStaff refused refund routing', () => {
  it('sends the refused refund to the picked Finance alert channel instead of the desk channel', async () => {
    routeFor.mockResolvedValue({ channel_id: 'C-ALERT', channel_name: 'refunds' });
    await alertStaff(alert);
    expect(routeFor).toHaveBeenCalledWith('FINANCE_REFUND_REFUSED');
    expect(announceRefundRefused).toHaveBeenCalledWith(refusedRefund);
    expect(send).not.toHaveBeenCalled();
  });

  it('falls back to the desk channel when no Finance route is picked', async () => {
    await alertStaff(alert);
    expect(announceRefundRefused).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith({ channel: 'C-FIN', text: '*Refund refused ORD-1*\nAmount 250\nReason: refused' });
  });

  it('never looks up the route for an alert that is not a refused refund', async () => {
    getRuntimeEnvValue.mockImplementation(async (k: string) => (k === 'SLACK_DEFAULT_CHANNEL' ? 'C-DEF' : ''));
    await alertStaff({ desk: 'LEGAL', title: 'Grievance G-1', lines: ['Due in 24h'] });
    expect(routeFor).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith({ channel: 'C-DEF', text: '*Grievance G-1*\nDue in 24h' });
  });

  it("tells the pet store's own managers in the default channel, never the Legal one", async () => {
    getRuntimeEnvValue.mockImplementation(async (k: string) => ({ SLACK_DEFAULT_CHANNEL: 'C-DEF', SLACK_LEGAL_CHANNEL: 'C-LEGAL' })[k] ?? '');
    await alertStaff({ desk: 'STORE', title: 'New store complaint: SGR-000001', lines: ['About: DELIVERY'] });
    expect(UserModel.find).toHaveBeenCalledWith(expect.objectContaining({ 'metadata.role_keys': 'ECOMM_STORE_MANAGER' }));
    expect(send).toHaveBeenCalledWith({ channel: 'C-DEF', text: '*New store complaint: SGR-000001*\nAbout: DELIVERY' });
  });

  it('sends the pet store desk, which has no channel of its own, to the default one', async () => {
    getRuntimeEnvValue.mockImplementation(async (k: string) => (k === 'SLACK_DEFAULT_CHANNEL' ? 'C-DEF' : ''));
    await alertStaff({ desk: 'STORE', title: 'New store ticket SST-000001', lines: ['Subject: Late'] });
    expect(getRuntimeEnvValue.mock.calls).toEqual([['SLACK_DEFAULT_CHANNEL']]);
    expect(send).toHaveBeenCalledWith({ channel: 'C-DEF', text: '*New store ticket SST-000001*\nSubject: Late' });
  });

  it('posts nothing when Slack is not connected, route or not', async () => {
    configured.mockResolvedValue(false);
    routeFor.mockResolvedValue({ channel_id: 'C-ALERT' });
    await alertStaff(alert);
    expect(routeFor).not.toHaveBeenCalled();
    expect(announceRefundRefused).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('posts nothing on the desk path when no channel is configured at all', async () => {
    getRuntimeEnvValue.mockResolvedValue('');
    await alertStaff(alert);
    expect(send).not.toHaveBeenCalled();
  });

  it('still mails the managers, and logs instead of throwing when the route lookup fails', async () => {
    lean.mockResolvedValue([
      { auth: { email: 'fm@duncit.com' }, profile: { first_name: 'Neha' } },
      { auth: { email: '' }, profile: {} },
    ]);
    routeFor.mockRejectedValue(new Error('db down'));
    await expect(alertStaff(alert)).resolves.toBeUndefined();
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'fm@duncit.com', subject: 'Refund refused ORD-1', vars: expect.objectContaining({ name: 'Neha', details: 'Amount 250 | Reason: refused' }) })
    );
    expect(warn).toHaveBeenCalledWith('staff-alert', 'FINANCE', expect.objectContaining({ title: 'Refund refused ORD-1' }));
  });
});
