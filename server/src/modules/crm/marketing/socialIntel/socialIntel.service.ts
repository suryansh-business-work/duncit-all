import { logs } from '@observability/log';
import { instagramHandleOf } from '@modules/crm/leadQuality/leadQuality.lead';
import { discoveryContext } from '../igLeads/igLead.discovery';
import { diagnoseError, diagnostic } from './socialIntel.errors';
import { fetchProfileWithMedia, MAX_SAMPLE, type FetchedProfile } from './socialIntel.fetch';
import { SNAPSHOT_RETENTION_MS, SocialIntelSnapshotModel, SocialIntelUsageModel, type SocialIntelSnapshotDoc } from './socialIntel.model';
import { loadSocialIntelSettings } from './socialIntel.settings';
import { INTEL_PROVIDER, type IntelDiagnostic, type IntelLookup, type IntelMedia, type IntelProfile } from './socialIntel.types';

/**
 * The one way Duncit reads another account's public Instagram profile.
 *
 *  - Reuse: a read is kept for the settings' cache window; asking again
 *    inside it costs nothing. Two callers asking for the same profile at the
 *    same moment share one request.
 *  - Budget: Duncit allows itself `hourly_request_budget` reads an hour, and
 *    after Meta says "rate limited" it stops asking for a while (a circuit
 *    breaker whose pause doubles, with jitter, up to an hour).
 *  - Retries: a temporary Meta failure is retried twice with backoff and
 *    jitter; nothing else is retried.
 *  - Failures never erase what was known: the last snapshot is returned,
 *    marked `stale`, with the diagnostic — and checks never score a stale read.
 */

const LOG = 'social-intel';
const HOUR_MS = 3_600_000;
const RETRIES = 2;
const BACKOFF_MS = 400;
const BREAKER_BASE_MS = 5 * 60_000;
const BREAKER_MAX_MS = HOUR_MS;

export interface LookupOptions {
  /** Recent posts to read; the settings' sample by default. */
  media_limit?: number | null;
  /** Ask Meta even when a fresh read is cached. */
  refresh?: boolean;
  /** Never ask Meta: answer from the last snapshot, however old (previews). */
  cache_only?: boolean;
  now?: Date;
}

/** Overridable in tests, so retries and breaker pauses do not wait on real clocks. */
export const intelTiming = {
  sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  jitter: () => Math.random(),
};

const breaker = { strikes: 0, openUntil: 0 };

/** Where the breaker stands (the health page shows it). */
export const breakerState = (now = Date.now()) => ({ open: breaker.openUntil > now, open_until: breaker.openUntil > now ? new Date(breaker.openUntil).toISOString() : null, strikes: breaker.strikes });

export const resetIntelBreaker = () => {
  breaker.strikes = 0;
  breaker.openUntil = 0;
};

function tripBreaker(now: number): void {
  breaker.strikes += 1;
  const pause = Math.min(BREAKER_BASE_MS * 2 ** (breaker.strikes - 1), BREAKER_MAX_MS);
  breaker.openUntil = now + pause * (0.8 + intelTiming.jitter() * 0.4);
}

const hourOf = (now: Date) => new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS);

type UsageOutcome = 'ok' | 'not_readable' | 'cache_hits' | { error: string };

/** Count one outcome on this hour's usage row. Never fails the read that triggered it. */
async function countUsage(now: Date, outcome: UsageOutcome, request: boolean): Promise<void> {
  const inc: Record<string, number> = request ? { requests: 1 } : {};
  if (typeof outcome === 'string') inc[outcome] = 1;
  else inc[`errors.${outcome.error}`] = 1;
  try {
    await SocialIntelUsageModel.updateOne({ provider: INTEL_PROVIDER, hour: hourOf(now) }, { $inc: inc }, { upsert: true });
  } catch (error) {
    logs.server.warn(LOG, 'usage', { error, msg: 'could not count a Business Discovery read' });
  }
}

async function budgetLeft(now: Date, budget: number): Promise<boolean> {
  const row = await SocialIntelUsageModel.findOne({ provider: INTEL_PROVIDER, hour: hourOf(now) }).select('requests').lean<{ requests?: number }>();
  return (row?.requests ?? 0) < budget;
}

function fromSnapshot(doc: SocialIntelSnapshotDoc, extra: Partial<IntelLookup>): IntelLookup {
  return {
    username: doc.username,
    status: doc.status === 'OK' ? 'OK' : 'NOT_READABLE',
    profile: (doc.profile as IntelProfile | null) ?? null,
    media: (doc.media as IntelMedia[]) ?? [],
    fields_unavailable: doc.fields_unavailable ?? [],
    fetched_at: doc.fetched_at.toISOString(),
    from_cache: true,
    stale: false,
    diagnostics: [],
    via_account: (doc.via_account as IntelLookup['via_account']) ?? null,
    ...extra,
  };
}

/** The read failed: the last snapshot (marked stale, never scored) or nothing, with why. */
function unavailable(username: string, snapshot: SocialIntelSnapshotDoc | null, problem: IntelDiagnostic): IntelLookup {
  if (snapshot?.status === 'OK') return fromSnapshot(snapshot, { status: 'UNAVAILABLE', stale: true, diagnostics: [problem] });
  return {
    username,
    status: 'UNAVAILABLE',
    profile: null,
    media: [],
    fields_unavailable: [],
    fetched_at: null,
    from_cache: false,
    stale: false,
    diagnostics: [problem],
    via_account: null,
  };
}

async function saveSnapshot(username: string, read: FetchedProfile | null, sample: number, via: IntelLookup['via_account'], now: Date, cacheHours: number) {
  const doc = {
    username,
    status: read ? 'OK' : 'NOT_READABLE',
    profile: read?.profile ?? null,
    media: read?.media ?? [],
    fields_unavailable: read?.fields_unavailable ?? [],
    sample_size: sample,
    via_account: via,
    fetched_at: now,
    fresh_until: new Date(now.getTime() + cacheHours * HOUR_MS),
    purge_at: new Date(now.getTime() + SNAPSHOT_RETENTION_MS),
  };
  await SocialIntelSnapshotModel.updateOne({ username }, { $set: doc }, { upsert: true });
}

/** One request to Meta, retried on a temporary failure. Each attempt is counted against the budget. */
async function readWithRetry(username: string, sample: number, now: Date): Promise<{ read: FetchedProfile | null; via: IntelLookup['via_account'] } | IntelDiagnostic> {
  const ctx = await discoveryContext();
  if (!ctx) return diagnostic('REAUTHORIZATION_REQUIRED', { now });
  const via = { handle: ctx.account.handle, provider: ctx.account.provider };
  let last: IntelDiagnostic | null = null;
  for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
    if (attempt > 0) await intelTiming.sleep(BACKOFF_MS * 2 ** (attempt - 1) * (1 + intelTiming.jitter()));
    try {
      const read = await fetchProfileWithMedia(ctx, username, sample);
      await countUsage(now, read ? 'ok' : 'not_readable', true);
      return { read, via };
    } catch (error) {
      last = diagnoseError(error, now);
      await countUsage(now, last.code === 'UNVERIFIABLE_PROFILE' ? 'not_readable' : { error: last.code }, true);
      if (last.code !== 'TEMPORARY_ERROR') return last;
    }
  }
  return last ?? diagnostic('TEMPORARY_ERROR', { now });
}

const inflight = new Map<string, Promise<IntelLookup>>();

async function lookupFresh(username: string, sample: number, options: LookupOptions, now: Date): Promise<IntelLookup> {
  const settings = await loadSocialIntelSettings(now.getTime());
  const snapshot = await SocialIntelSnapshotModel.findOne({ username }).lean<SocialIntelSnapshotDoc>();
  if (options.cache_only) {
    if (!snapshot) return unavailable(username, null, diagnostic('INSUFFICIENT_EVIDENCE', { detail: 'this profile has not been read yet', now }));
    return fromSnapshot(snapshot, snapshot.status === 'OK' ? {} : { diagnostics: [diagnostic('UNVERIFIABLE_PROFILE', { now })] });
  }
  const coversSample = snapshot && (snapshot.sample_size >= sample || snapshot.status === 'NOT_READABLE');
  if (!options.refresh && snapshot && snapshot.fresh_until > now && coversSample) {
    await countUsage(now, 'cache_hits', false);
    return fromSnapshot(snapshot, snapshot.status === 'OK' ? {} : { diagnostics: [diagnostic('UNVERIFIABLE_PROFILE', { now })] });
  }
  if (breaker.openUntil > now.getTime()) {
    return unavailable(username, snapshot, diagnostic('RATE_LIMITED', { detail: `reads are paused until ${new Date(breaker.openUntil).toISOString()}`, now }));
  }
  if (!(await budgetLeft(now, settings.hourly_request_budget))) {
    return unavailable(username, snapshot, diagnostic('RATE_LIMITED', { detail: `Duncit's own budget of ${settings.hourly_request_budget} reads this hour is used up`, now }));
  }
  const outcome = await readWithRetry(username, sample, now);
  if ('code' in outcome) {
    if (outcome.code === 'RATE_LIMITED') tripBreaker(now.getTime());
    if (outcome.code !== 'UNVERIFIABLE_PROFILE') return unavailable(username, snapshot, outcome);
    await saveSnapshot(username, null, sample, null, now, settings.cache_hours);
    return { ...unavailable(username, null, outcome), status: 'NOT_READABLE', fetched_at: now.toISOString() };
  }
  breaker.strikes = 0;
  await saveSnapshot(username, outcome.read, sample, outcome.via, now, settings.cache_hours);
  const diagnostics = outcome.read?.partial_error ? [diagnoseError(outcome.read.partial_error, now)] : [];
  if (!outcome.read) diagnostics.push(diagnostic('UNVERIFIABLE_PROFILE', { now }));
  return {
    username,
    status: outcome.read ? 'OK' : 'NOT_READABLE',
    profile: outcome.read?.profile ?? null,
    media: outcome.read?.media ?? [],
    fields_unavailable: outcome.read?.fields_unavailable ?? [],
    fetched_at: now.toISOString(),
    from_cache: false,
    stale: false,
    diagnostics,
    via_account: outcome.via,
  };
}

/**
 * A profile and its recent media by username (or profile link). An
 * unusable username answers NOT_READABLE without calling Meta.
 */
export async function lookupProfile(raw: string, options: LookupOptions = {}): Promise<IntelLookup> {
  const now = options.now ?? new Date();
  const username = instagramHandleOf(raw);
  if (!username) {
    return { ...unavailable(raw.slice(0, 60), null, diagnostic('UNVERIFIABLE_PROFILE', { detail: 'not an Instagram username or profile link', now })), status: 'NOT_READABLE' };
  }
  // Registered before anything is awaited, so callers asking at the same moment always share it.
  const key = `${username}|${options.media_limit ?? 'default'}|${options.refresh ? 'r' : ''}${options.cache_only ? 'c' : ''}`;
  const running = inflight.get(key);
  if (running) return running;
  const pending = (async () => {
    const settings = await loadSocialIntelSettings(now.getTime());
    const sample = Math.min(Math.max(Math.trunc(options.media_limit ?? settings.media_sample), 1), MAX_SAMPLE);
    return lookupFresh(username, sample, options, now);
  })().finally(() => inflight.delete(key));
  inflight.set(key, pending);
  return pending;
}
