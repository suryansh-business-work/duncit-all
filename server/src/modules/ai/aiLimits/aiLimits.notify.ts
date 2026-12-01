import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { getUrlConfigs } from '@config/url-configs';
import { appDateTime } from '@utils/app-time';
import { escapeHtml } from '@utils/html';
import { trimTrailingSlash } from '@utils/url';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { roleHolderIds } from '@modules/hr/hr.notify';
import { consoleUrl } from '@modules/platform/portalMode/portalMode.links';
import { PORTAL_ROLE_REQUIREMENTS } from '@modules/portals/portal.constants';
import { sendEmail } from '@services/email/email.service';
import type { EmailCategory } from '@services/email/email.provider';
import { loadNotifyRecipients, recipientName } from '@services/notify/notify.recipients';
import type { IAiLimitRequest } from './aiLimits.model';
import { appName, attributionNow, channelName } from './aiLimits.attribution';
import { periodEnd } from './aiLimits.period';
import type { AiLimitSettings } from './aiLimits.settings';
import { CRM_APP, type AiAllowance, type AiLimitScope } from './aiLimits.types';

/**
 * Who is told what about AI limits: the person whose allowance ran out, the
 * admins who can raise it, and the person again once their request is decided.
 * Emails come from templates the Communications portal owns. Nothing here
 * throws — a notice that fails must never undo a call or a decision.
 */

const ADMIN_ROLES = [...PORTAL_ROLE_REQUIREMENTS.ai, 'SUPER_ADMIN'];
const ADMIN_PATH = { people: '/limits/people', apps: '/limits/apps', requests: '/limits/requests' } as const;
const MY_PAGE = '/account/ai-usage';

/** A figure as an email prints it: "$4.98", or the tokens when that is the ceiling. */
export const money = (usd: number): string => `$${usd.toFixed(2)}`;

export function usedText(allowance: Pick<AiAllowance, 'used_usd' | 'used_tokens' | 'limit_usd'>): string {
  return allowance.limit_usd === null ? `${allowance.used_tokens.toLocaleString('en-US')} tokens` : money(allowance.used_usd);
}

export function limitText(allowance: Pick<AiAllowance, 'limit_usd' | 'limit_tokens'>): string {
  const parts = [
    ...(allowance.limit_usd === null ? [] : [money(allowance.limit_usd)]),
    ...(allowance.limit_tokens === null ? [] : [`${allowance.limit_tokens.toLocaleString('en-US')} tokens`]),
  ];
  return parts.join(' / ') || 'No limit';
}

/** The page where this person sees their own usage, on the app they are in. */
export async function myUsageUrl(place: { channel: string; app: string }): Promise<string> {
  const portal = place.app === CRM_APP ? 'crm' : place.app;
  const profile = place.channel === 'PORTAL' ? consoleUrl(portal, '/profile') : null;
  // Every console's tabs are read from this parameter (@duncit/tabs' TAB_PARAM).
  if (profile) return `${profile}?selectedtab=ai-usage`;
  return `${trimTrailingSlash((await getUrlConfigs()).mwebUrl)}${MY_PAGE}`;
}

const adminUrl = (path: string, query = ''): string => `${consoleUrl('ai', path) ?? path}${query}`;

interface Notice {
  source: string;
  title: string;
  body: string;
  link: string;
  template: string;
  subject: string;
  category: EmailCategory;
  vars: Record<string, string>;
}

async function inApp(ids: readonly string[], notice: Notice): Promise<void> {
  try {
    await notificationService.create({ scope: 'USER', target_user_ids: [...ids], title: notice.title, body: notice.body, link_url: notice.link, silent: false });
  } catch (error) {
    logs.server.warn('aiLimits', 'in-app', { error, notice: notice.source, recipients: ids.length });
  }
}

/** Template values are substituted as they are, so what a person typed is escaped here. */
const escaped = (vars: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(vars).map(([key, value]) => [key, key.endsWith('_url') ? value : escapeHtml(value)]));

async function email(recipients: ReadonlyArray<{ to: string; name: string }>, notice: Notice): Promise<void> {
  try {
    await Promise.all(
      recipients.map(({ to, name }) =>
        sendEmail({ to, subject: notice.subject, template: notice.template, category: notice.category, vars: escaped({ ...notice.vars, name }) }),
      ),
    );
  } catch (error) {
    logs.server.warn('aiLimits', 'email', { error, template: notice.template, recipients: recipients.length });
  }
}

/** Accounts as email recipients; an account with no address is told in the app only. */
async function addressed(ids: readonly string[]): Promise<Array<{ to: string; name: string }>> {
  const users = await loadNotifyRecipients(ids);
  return [...users.values()].flatMap((user) => (user.auth?.email ? [{ to: user.auth.email, name: recipientName(user) }] : []));
}

async function tellAdmins(settings: AiLimitSettings, notice: Notice): Promise<void> {
  const ids = await roleHolderIds(ADMIN_ROLES);
  if (ids.length > 0) await inApp(ids, notice);
  if (!settings.email_admins) return;
  const known = await addressed(ids);
  const seen = new Set(known.map(({ to }) => to.toLowerCase()));
  const extra = settings.alert_emails.filter((address) => !seen.has(address)).map((to) => ({ to, name: 'there' }));
  await email([...known, ...extra], notice);
}

async function tellUser(userId: string, settings: AiLimitSettings, notice: Notice): Promise<void> {
  if (!Types.ObjectId.isValid(userId)) return;
  await inApp([userId], notice);
  if (settings.email_users) await email(await addressed([userId]), notice);
}

/** What an allowance belongs to, in the words an admin reads. */
async function ownerName(scope: AiLimitScope, key: string): Promise<string> {
  if (scope === 'CHANNEL') return channelName(key);
  if (scope === 'APP') return appName(key);
  // A call site may name somebody who is not an account.
  if (!Types.ObjectId.isValid(key)) return key;
  const [user] = [...(await loadNotifyRecipients([key])).values()];
  const address = user?.auth?.email;
  const name = recipientName(user);
  return address ? `${name} (${address})` : name;
}

async function sendReached(allowance: AiAllowance, settings: AiLimitSettings, place: { channel: string; app: string }): Promise<void> {
  const owner = await ownerName(allowance.scope, allowance.key);
  const figures = { used: usedText(allowance), limit: limitText(allowance), resets_at: appDateTime(periodEnd(settings.period)) };
  const review = allowance.scope === 'USER' ? adminUrl(ADMIN_PATH.people, `?user=${allowance.key}`) : adminUrl(ADMIN_PATH.apps);
  const admins = tellAdmins(settings, {
    source: 'reached-admin',
    title: 'AI usage limit reached',
    body: `${owner} used ${figures.used} of ${figures.limit}. AI is paused for them until ${figures.resets_at}.`,
    link: review,
    template: 'ai-limit-reached-admin',
    subject: `AI usage limit reached: ${owner}`,
    category: 'internal',
    vars: { owner, ...figures, place: appName(place.app), review_url: review },
  });
  if (allowance.scope !== 'USER') return admins;
  const link = await myUsageUrl(place);
  const user = tellUser(allowance.key, settings, {
    source: 'reached-user',
    title: 'Your AI usage limit is reached',
    body: `You used ${figures.used} of ${figures.limit}. AI starts again on ${figures.resets_at}. You can request more.`,
    link,
    template: 'ai-limit-reached',
    subject: 'Your Duncit AI usage limit is reached',
    category: 'transactional',
    vars: { ...figures, usage_url: link },
  });
  await Promise.all([admins, user]);
}

const run = (what: string, work: Promise<void>): void => {
  work.catch((error: unknown) => logs.server.warn('aiLimits', what, { error }));
};

/** An allowance was just used up. Called once per allowance and period. */
export function alertReached(allowance: AiAllowance, settings: AiLimitSettings): void {
  run('alert-reached', sendReached(allowance, settings, attributionNow()));
}

type RequestNotice = Pick<IAiLimitRequest, 'user_id' | 'scope' | 'key' | 'requested_usd' | 'reason' | 'channel' | 'app' | 'limit_usd' | 'used_usd'>;

async function sendRequested(request: RequestNotice, settings: AiLimitSettings): Promise<void> {
  const requester = await ownerName('USER', request.user_id);
  const review = adminUrl(ADMIN_PATH.requests);
  const vars = {
    requester,
    asked_for: money(request.requested_usd),
    used: money(request.used_usd),
    limit: request.limit_usd === null ? 'No limit' : money(request.limit_usd),
    place: appName(request.app),
    reason: request.reason,
    review_url: review,
  };
  await tellAdmins(settings, {
    source: 'requested',
    title: 'More AI usage requested',
    body: `${requester} asked for ${vars.asked_for} more AI usage.`,
    link: review,
    template: 'ai-limit-requested',
    subject: `AI usage request from ${requester}`,
    category: 'internal',
    vars,
  });
}

/** Somebody asked for more. */
export function alertRequested(request: RequestNotice, settings: AiLimitSettings): void {
  run('alert-requested', sendRequested(request, settings));
}

type DecisionNotice = Pick<IAiLimitRequest, 'user_id' | 'status' | 'granted_usd' | 'grant_mode' | 'decision_note' | 'channel' | 'app' | 'requested_usd'>;

async function sendDecided(request: DecisionNotice, settings: AiLimitSettings): Promise<void> {
  const approved = request.status === 'APPROVED';
  const link = await myUsageUrl(request);
  const until = request.grant_mode === 'ALWAYS' ? 'Every period from now on' : `Until ${appDateTime(periodEnd(settings.period))}`;
  const decision = approved ? 'Approved' : 'Declined';
  const given = money(request.granted_usd ?? 0);
  await tellUser(request.user_id, settings, {
    source: 'decided',
    title: `Your AI usage request was ${decision.toLowerCase()}`,
    body: approved ? `You have ${given} more AI usage. ${until}.` : request.decision_note,
    link,
    template: 'ai-limit-decided',
    subject: `Your AI usage request was ${decision.toLowerCase()}`,
    category: 'transactional',
    vars: {
      decision,
      asked_for: money(request.requested_usd),
      given,
      valid_for: approved ? until : '-',
      note: request.decision_note || '-',
      usage_url: link,
    },
  });
}

/** Their request was answered. */
export function alertDecided(request: DecisionNotice, settings: AiLimitSettings): void {
  run('alert-decided', sendDecided(request, settings));
}
