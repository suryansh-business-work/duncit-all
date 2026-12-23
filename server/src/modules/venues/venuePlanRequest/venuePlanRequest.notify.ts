import { logs } from '@observability/log';
import { escapeHtml } from '@utils/html';
import { sendEmail } from '@services/email/email.service';
import { queueSlackAlert } from '@modules/platform/slack/alerts/slackAlert.notify';
import { VENUE_PLAN_NAMES } from '@modules/venues/venuePlan/venuePlan.constants';
import type { IVenuePlanRequest } from './venuePlanRequest.model';

/** The Venues console page the Slack post's button opens. */
export const PLAN_REQUESTS_PATH = '/plan-requests';
/** The confirmation the visitor gets (Communications portal › Email Templates). */
export const PLAN_REQUEST_EMAIL = 'venue-plan-request-received';

const LOG = 'venue-plan-request';

type RequestDoc = Pick<
  IVenuePlanRequest,
  '_id' | 'plan' | 'name' | 'email' | 'phone_extension' | 'phone_number' | 'description' | 'created_at'
>;

const phoneOf = (doc: RequestDoc) => `${doc.phone_extension} ${doc.phone_number}`;

/**
 * What a visitor typed, made safe for the email body. The braces too: the
 * template fills {{vars}} in several passes, so a typed {{name}} would
 * otherwise be filled in as if the template had asked for it.
 */
const typed = (value: string) => escapeHtml(value).replaceAll('{', '&#123;').replaceAll('}', '&#125;');

/** Post the request on the channel picked for it in Venues › Plan requests › Slack alerts. Never waits, never throws. */
export function announcePlanRequest(doc: RequestDoc): void {
  queueSlackAlert({
    event: 'VENUES_PLAN_REQUEST',
    entityId: doc._id.toHexString(),
    reference: doc.name,
    path: PLAN_REQUESTS_PATH,
    summary: doc.description,
    fields: [
      { label: 'email.slackAlert.field.plan', value: VENUE_PLAN_NAMES[doc.plan] },
      { label: 'email.slackAlert.field.name', value: doc.name },
      { label: 'email.slackAlert.field.email', value: doc.email },
      { label: 'email.slackAlert.field.phone', value: phoneOf(doc) },
    ],
    at: doc.created_at,
  });
}

/**
 * Tell the visitor we have their request, with what they sent.
 *
 * The request is already saved, so a mail that is not sent is logged and the
 * visitor still sees their thank-you: sendEmail records every outcome in the
 * email log, and a refusal is logged here too, naming the request.
 */
export async function confirmPlanRequest(doc: RequestDoc): Promise<boolean> {
  const planName = VENUE_PLAN_NAMES[doc.plan];
  const requestId = doc._id.toHexString();
  try {
    const result = await sendEmail({
      to: doc.email,
      subject: `We got your request for the ${planName} plan`,
      template: PLAN_REQUEST_EMAIL,
      category: 'transactional',
      vars: {
        name: typed(doc.name),
        plan_name: planName,
        phone: typed(phoneOf(doc)),
        email: typed(doc.email),
        description: typed(doc.description),
      },
    });
    if (result.skipped) logs.server.warn(LOG, 'confirmation-not-sent', { request_id: requestId, reason: result.reason ?? '' });
    return !result.skipped;
  } catch (error) {
    logs.server.warn(LOG, 'confirmation-failed', { request_id: requestId, error });
    return false;
  }
}
