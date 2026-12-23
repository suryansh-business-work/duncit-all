/**
 * What the venues team sees on Slack and what the visitor gets by email once a
 * plan request is saved. Neither may fail the request: a Slack post is only
 * queued, and an email that is not sent — refused or thrown — is logged with
 * the request's id and reported as false.
 */
import { Types } from 'mongoose';

const warn = jest.fn();
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: (...a: unknown[]) => warn(...a), error: jest.fn() } } }));
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn() }));
jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({ queueSlackAlert: jest.fn() }));

import { sendEmail } from '@services/email/email.service';
import { queueSlackAlert } from '@modules/platform/slack/alerts/slackAlert.notify';
import { PLAN_REQUEST_EMAIL, PLAN_REQUESTS_PATH, announcePlanRequest, confirmPlanRequest } from '../../venuePlanRequest.notify';

const id = new Types.ObjectId();
const DOC = {
  _id: id,
  plan: 'AI_SMART_PLUS' as const,
  name: 'Asha <b>Verma</b>',
  email: 'asha@brewlab.in',
  phone_extension: '+91',
  phone_number: '9876543210',
  description: 'Two cafes & a "bar" — we want cameras. {{name}}',
  created_at: new Date('2026-12-23T08:00:00.000Z'),
};
const SENT = { messageId: 'm1', provider: 'smtp', accepted: ['asha@brewlab.in'], rejected: [] };

beforeEach(() => jest.clearAllMocks());

describe('announcePlanRequest', () => {
  it('queues one post on the Venues channel with the plan, the person and their words', () => {
    announcePlanRequest(DOC);
    expect(queueSlackAlert).toHaveBeenCalledTimes(1);
    expect(queueSlackAlert).toHaveBeenCalledWith({
      event: 'VENUES_PLAN_REQUEST',
      entityId: id.toHexString(),
      reference: DOC.name,
      path: PLAN_REQUESTS_PATH,
      summary: DOC.description,
      fields: [
        { label: 'email.slackAlert.field.plan', value: 'AI Smart Plus' },
        { label: 'email.slackAlert.field.name', value: DOC.name },
        { label: 'email.slackAlert.field.email', value: 'asha@brewlab.in' },
        { label: 'email.slackAlert.field.phone', value: '+91 9876543210' },
      ],
      at: DOC.created_at,
    });
    expect(PLAN_REQUESTS_PATH).toBe('/plan-requests');
  });
});

describe('confirmPlanRequest', () => {
  it('mails the visitor what they sent, escaped for the HTML body and never read as a template variable', async () => {
    jest.mocked(sendEmail).mockResolvedValue(SENT);
    await expect(confirmPlanRequest(DOC)).resolves.toBe(true);
    expect(sendEmail).toHaveBeenCalledWith({
      to: 'asha@brewlab.in',
      subject: 'We got your request for the AI Smart Plus plan',
      template: PLAN_REQUEST_EMAIL,
      category: 'transactional',
      vars: {
        name: 'Asha &lt;b&gt;Verma&lt;/b&gt;',
        plan_name: 'AI Smart Plus',
        phone: '+91 9876543210',
        email: 'asha@brewlab.in',
        description: 'Two cafes &amp; a &quot;bar&quot; — we want cameras. &#123;&#123;name&#125;&#125;',
      },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs an email that was not sent, naming the request and the reason, and reports false', async () => {
    jest.mocked(sendEmail).mockResolvedValue({ ...SENT, accepted: [], skipped: true, reason: 'Template switched off' });
    await expect(confirmPlanRequest(DOC)).resolves.toBe(false);
    expect(warn).toHaveBeenCalledWith('venue-plan-request', 'confirmation-not-sent', { request_id: id.toHexString(), reason: 'Template switched off' });
  });

  it('logs a skipped email that gave no reason with an empty one', async () => {
    jest.mocked(sendEmail).mockResolvedValue({ ...SENT, skipped: true });
    await expect(confirmPlanRequest(DOC)).resolves.toBe(false);
    expect(warn).toHaveBeenCalledWith('venue-plan-request', 'confirmation-not-sent', { request_id: id.toHexString(), reason: '' });
  });

  it('never throws: a mailer that blows up is logged and reported as false', async () => {
    const error = new Error('SMTP down');
    jest.mocked(sendEmail).mockRejectedValue(error);
    await expect(confirmPlanRequest(DOC)).resolves.toBe(false);
    expect(warn).toHaveBeenCalledWith('venue-plan-request', 'confirmation-failed', { request_id: id.toHexString(), error });
  });
});
