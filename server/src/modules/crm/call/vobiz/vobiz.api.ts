import { accountPath, num, text, vobizError, vobizRequest, type VobizAuth } from './vobiz.client';

/**
 * Vobiz account resources the CRM uses: placing and ending calls, the cost of
 * a finished call (its CDR), the account's balance and price tier, and the
 * call-detail list the Communications portal shows.
 */

export interface PlaceCallInput {
  from: string;
  to: string;
  answerUrl: string;
  ringUrl: string;
  hangupUrl: string;
  /** Seconds after answer the call is cut at. */
  timeLimit?: number;
}

export type PlaceCallResult = { ok: true; callUuid: string } | { ok: false; message: string; status: number };

export async function placeVobizCall(auth: VobizAuth, input: PlaceCallInput): Promise<PlaceCallResult> {
  const res = await vobizRequest(auth, accountPath(auth, '/Call/'), {
    json: {
      from: input.from,
      to: input.to,
      answer_url: input.answerUrl,
      answer_method: 'POST',
      ring_url: input.ringUrl,
      ring_method: 'POST',
      hangup_url: input.hangupUrl,
      hangup_method: 'POST',
      ...(input.timeLimit ? { time_limit: input.timeLimit } : {}),
    },
  });
  // `request_uuid` is the call's uuid until a callback names it (Vobiz treats them alike).
  const uuid = text(res.data.request_uuid) || text(res.data.call_uuid);
  if (!res.ok || !uuid) return { ok: false, message: vobizError(res, 'Vobiz refused the call'), status: res.status };
  return { ok: true, callUuid: uuid };
}

/** End a live call. 204 = ended; 404 = it had already ended, which is the same outcome. */
export async function hangupVobizCall(auth: VobizAuth, callUuid: string): Promise<{ ok: boolean; message: string }> {
  const res = await vobizRequest(auth, accountPath(auth, `/Call/${encodeURIComponent(callUuid)}/`), { method: 'DELETE' });
  if (res.ok || res.status === 404) return { ok: true, message: 'Call ended' };
  return { ok: false, message: vobizError(res, 'Vobiz could not end the call') };
}

/** A live call's status (`in-progress`, `ringing`…), or null once it is no longer live. */
export async function vobizLiveStatus(auth: VobizAuth, callUuid: string): Promise<string | null> {
  const res = await vobizRequest(auth, accountPath(auth, `/Call/${encodeURIComponent(callUuid)}/?status=live`));
  return res.ok ? text(res.data.call_status) || null : null;
}

export interface VobizCdr {
  uuid: string;
  from: string;
  to: string;
  direction: string;
  /** Ring + talk, seconds. */
  duration: number;
  /** Billable talk seconds. */
  billsec: number;
  /** What the call cost, streaming included. */
  totalCost: number | null;
  streamingCost: number | null;
  currency: string;
  hangupCause: string;
  hangupSource: string;
  answeredAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

export function toCdr(raw: Record<string, unknown>): VobizCdr {
  return {
    uuid: text(raw.uuid),
    from: text(raw.caller_id_number),
    to: text(raw.destination_number),
    direction: text(raw.call_direction),
    duration: num(raw.duration) ?? 0,
    billsec: num(raw.billsec) ?? 0,
    totalCost: num(raw.total_cost) ?? num(raw.cost),
    streamingCost: num(raw.streaming_cost),
    currency: text(raw.currency),
    hangupCause: text(raw.hangup_cause_name) || text(raw.hangup_cause),
    hangupSource: text(raw.hangup_source),
    answeredAt: text(raw.answer_time) || null,
    startedAt: text(raw.start_time) || null,
    endedAt: text(raw.end_time) || null,
  };
}

/** One finished call's record (by its CallUUID), or null while Vobiz has not written it yet. */
export async function vobizCdr(auth: VobizAuth, callUuid: string): Promise<VobizCdr | null> {
  const res = await vobizRequest(auth, accountPath(auth, `/cdr/${encodeURIComponent(callUuid)}`));
  const data = res.data.data;
  if (!res.ok || !data || typeof data !== 'object') return null;
  return toCdr(data as Record<string, unknown>);
}

export interface VobizCdrQuery {
  page: number;
  perPage: number;
  /** YYYY-MM-DD; Vobiz needs both ends or neither. */
  startDate?: string | null;
  endDate?: string | null;
  fromNumber?: string | null;
  toNumber?: string | null;
}

export interface VobizCdrPage {
  rows: VobizCdr[];
  total: number;
  summary: { totalCalls: number; answeredCalls: number; totalCost: number; billableSeconds: number; durationSeconds: number };
}

export async function vobizCdrPage(auth: VobizAuth, query: VobizCdrQuery): Promise<{ ok: true; page: VobizCdrPage } | { ok: false; message: string }> {
  const params = new URLSearchParams({ page: String(query.page), per_page: String(Math.min(Math.max(query.perPage, 1), 100)) });
  if (query.startDate && query.endDate) {
    params.set('start_date', query.startDate);
    params.set('end_date', query.endDate);
  }
  if (query.fromNumber) params.set('from_number', query.fromNumber);
  if (query.toNumber) params.set('to_number', query.toNumber);
  const res = await vobizRequest(auth, accountPath(auth, `/cdr?${params.toString()}`));
  if (!res.ok) return { ok: false, message: vobizError(res, 'Vobiz call records could not be read') };
  const list = Array.isArray(res.data.data) ? (res.data.data as Record<string, unknown>[]) : [];
  const pagination = (res.data.pagination ?? {}) as Record<string, unknown>;
  const summary = (res.data.summary ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    page: {
      rows: list.map(toCdr),
      total: num(pagination.total) ?? list.length,
      summary: {
        totalCalls: num(summary.totalCalls) ?? 0,
        answeredCalls: num(summary.answeredCalls) ?? 0,
        totalCost: num(summary.total_cost) ?? 0,
        billableSeconds: num(summary.total_billable_seconds) ?? 0,
        durationSeconds: num(summary.total_duration_seconds) ?? 0,
      },
    },
  };
}

export interface VobizBalance {
  currency: string;
  balance: number;
  available: number;
  reserved: number;
  promotional: number;
  creditLimit: number;
  postpaid: boolean;
  lowBalanceThreshold: number | null;
}

export async function vobizBalance(auth: VobizAuth, currency: string): Promise<{ ok: true; balance: VobizBalance } | { ok: false; message: string; status: number }> {
  const res = await vobizRequest(auth, accountPath(auth, `/balance/${encodeURIComponent(currency)}`));
  if (!res.ok) return { ok: false, message: vobizError(res, 'Vobiz balance could not be read'), status: res.status };
  const d = res.data;
  return {
    ok: true,
    balance: {
      currency: text(d.currency) || currency,
      balance: num(d.balance) ?? 0,
      available: num(d.available_balance) ?? num(d.balance) ?? 0,
      reserved: num(d.reserved_funds) ?? 0,
      promotional: num(d.promotional_balance) ?? 0,
      creditLimit: num(d.credit_limit) ?? 0,
      postpaid: d.is_postpaid === true,
      lowBalanceThreshold: num(d.low_balance_threshold),
    },
  };
}

export interface VobizPricing {
  ratePerMinute: number | null;
  billingIncrementSeconds: number | null;
  minimumDurationSeconds: number | null;
  currency: string;
}

/** The account's per-minute price tier, from `GET /auth/me`. */
export async function vobizPricing(auth: VobizAuth): Promise<VobizPricing | null> {
  const res = await vobizRequest(auth, '/auth/me');
  if (!res.ok) return null;
  const tier = (res.data.pricing_tier ?? {}) as Record<string, unknown>;
  return {
    ratePerMinute: num(tier.rate_per_minute),
    billingIncrementSeconds: num(tier.billing_increment_seconds),
    minimumDurationSeconds: num(tier.minimum_duration_seconds),
    currency: text(tier.currency),
  };
}
