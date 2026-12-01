import type { AuthUser } from '@context';
import { AiLimitRequestModel, type IAiLimitRequest } from './aiLimits.model';
import { stopReason } from './aiLimits.allowance';
import { appName, attributionNow, channelName } from './aiLimits.attribution';
import { targetsOf } from './aiLimits.counters';
import { allowancesFor } from './aiLimits.guard';
import { periodEnd, periodStart } from './aiLimits.period';
import { usageReport } from './aiLimits.report';
import { requestPub } from './aiLimits.requests';
import { peopleById } from './aiLimits.rows';
import { getAiLimitSettings } from './aiLimits.settings';
import { subscriptionCallsOf } from './aiLimits.subscription';

/** How many of a person's past requests their page lists. */
const RECENT_REQUESTS = 5;

/**
 * A person's own AI usage: what is left, when it starts again, what it went on
 * and from where, and their requests for more. Always the caller's own.
 */
export async function myAiUsage(user: AuthUser, rangeDays?: number | null) {
  const settings = await getAiLimitSettings();
  const place = attributionNow(user.id);
  const [allowances, report, requests, subscription, people] = await Promise.all([
    allowancesFor(targetsOf(place), settings),
    usageReport({ range_days: rangeDays, user_id: user.id }),
    AiLimitRequestModel.find({ user_id: user.id }).sort({ created_at: -1 }).limit(RECENT_REQUESTS).lean<IAiLimitRequest[]>(),
    subscriptionCallsOf(user.id, periodStart(settings.period)),
    peopleById([user.id]),
  ]);
  const mine = allowances[0];
  // Their own allowance may be fine while the app they are in has run out.
  const stopped = settings.enabled ? allowances.find((allowance) => stopReason(allowance) !== null) : undefined;
  const placeName = stopped?.scope === 'CHANNEL' ? channelName(stopped.key) : appName(stopped?.key ?? '');
  return {
    enabled: settings.enabled,
    period: settings.period,
    period_start: periodStart(settings.period).toISOString(),
    resets_at: periodEnd(settings.period).toISOString(),
    limit_usd: mine.limit_usd,
    limit_tokens: mine.limit_tokens,
    bonus_usd: mine.bonus_usd,
    used_usd: mine.used_usd,
    used_tokens: mine.used_tokens,
    calls: mine.calls,
    percent: mine.percent,
    state: mine.state,
    can_use: !stopped,
    stopped_by: stopped?.scope ?? null,
    stopped_name: stopped && stopped.scope !== 'USER' ? placeName : '',
    range_days: report.range_days,
    by_feature: report.by_feature,
    by_app: report.by_app,
    by_device: report.by_device,
    series: report.series,
    subscription_calls: subscription.calls,
    subscription_estimated_tokens: subscription.estimated_tokens,
    pending_request: requests.filter((request) => request.status === 'PENDING').map((request) => requestPub(request, people))[0] ?? null,
    requests: requests.map((request) => requestPub(request, people)),
  };
}
