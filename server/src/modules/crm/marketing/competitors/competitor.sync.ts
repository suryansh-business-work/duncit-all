import { addDays, addHours } from 'date-fns';
import { inSequence } from '@utils/in-sequence';
import { isDuplicateKeyError } from '@utils/mongo-error';
import type { RunContext } from '../runs/marketingRun.service';
import { parseLink, sourceKey, type ParsedLink } from './competitor.links';
import {
  CompetitorBusinessModel,
  CompetitorItemModel,
  CompetitorModel,
  CompetitorSnapshotModel,
  CompetitorSourceModel,
  type CompetitorSourceDoc,
} from './competitor.model';
import { dayOf } from './competitor.scoring';
import type { CompetitorSettings } from './competitor.settings';
import { LIMITS, type ReadableSource, type SourceKind, type SourceOwner, type SourceRead } from './competitor.types';
import { readSource } from './readers';

/**
 * Reading what is due and keeping it: the source's latest figures, one row a
 * day for the growth lines, and what was posted. A failed read keeps the last
 * figures and is tried again later, waiting longer each time it fails.
 */
export interface Subject {
  owner: SourceOwner;
  id: string;
  name: string;
  city: string;
}

export const readableSource = (source: CompetitorSourceDoc, subject: Subject): ReadableSource => ({
  id: String(source._id),
  kind: source.kind as SourceKind,
  url: source.url,
  handle: source.handle,
  social_account_id: source.social_account_id,
  subject: subject.name,
  city: subject.city,
});

const MAX_BACKOFF_HOURS = 24 * 7;

/** When a source is read next: the settings' pace, doubled for each failure in a row, up to a week. */
export function nextSyncAt(now: Date, everyHours: number, fails: number): Date {
  return addHours(now, Math.min(MAX_BACKOFF_HOURS, everyHours * 2 ** Math.min(fails, 6)));
}

async function saveItems(source: CompetitorSourceDoc, read: SourceRead, retentionDays: number, now: Date): Promise<number> {
  if (read.items.length === 0) return 0;
  const purge_at = addDays(now, retentionDays);
  const result = await CompetitorItemModel.bulkWrite(
    read.items.map((item) => ({
      updateOne: {
        filter: { source_id: String(source._id), external_id: item.external_id },
        update: {
          $set: { ...item, owner: source.owner, owner_id: source.owner_id, source_kind: source.kind, last_seen_at: now, purge_at },
          $setOnInsert: { first_seen_at: now },
        },
        upsert: true,
      },
    }))
  );
  return result.upsertedCount;
}

/** Whether a read brought figures, so the stored ones are replaced only by real ones. */
const hasRead = (read: SourceRead): boolean => read.status === 'OK' || read.status === 'PARTIAL';

async function saveSnapshot(source: CompetitorSourceDoc, read: SourceRead, now: Date): Promise<void> {
  await CompetitorSnapshotModel.updateOne(
    { source_id: String(source._id), day: dayOf(now) },
    { $set: { owner: source.owner, owner_id: source.owner_id, followers: read.metrics.followers ?? read.metrics.members, metrics: read.metrics } },
    { upsert: true }
  );
}

export interface SourceOutcome {
  status: SourceRead['status'];
  message: string;
  new_items: number;
  links: string[];
}

/** Read one source and keep what it said. */
export async function syncSource(source: CompetitorSourceDoc, subject: Subject, settings: CompetitorSettings, now: Date): Promise<SourceOutcome> {
  const read = await readSource(readableSource(source, subject), {
    posts: settings.posts_per_source,
    pages: settings.pages_per_site,
    messages: settings.messages_per_group,
    now,
  });
  const fails = read.status === 'FAILED' ? (source.fails ?? 0) + 1 : 0;
  const state = { status: read.status, message: read.message, read_by: read.read_by, fails, next_sync_at: nextSyncAt(now, settings.sync_every_hours, fails) };
  if (!hasRead(read)) {
    await CompetitorSourceModel.updateOne({ _id: source._id }, { $set: state });
    return { status: read.status, message: read.message, new_items: 0, links: [] };
  }
  await CompetitorSourceModel.updateOne(
    { _id: source._id },
    { $set: { ...state, profile: read.profile, metrics: read.metrics, facts: read.facts, last_synced_at: now } }
  );
  await saveSnapshot(source, read, now);
  return { status: read.status, message: read.message, new_items: await saveItems(source, read, settings.retention_days, now), links: read.links };
}

/** Save a source once; the same place again for the same owner is left as it is. Answers whether it was new. */
export async function addSourceIfNew(subject: Pick<Subject, 'owner' | 'id'>, link: ParsedLink, extra: { origin: 'MANUAL' | 'FOUND'; label?: string; created_by?: string }): Promise<boolean> {
  try {
    await CompetitorSourceModel.create({
      owner: subject.owner,
      owner_id: subject.id,
      kind: link.kind,
      url: link.url,
      handle: link.handle,
      key: sourceKey(link),
      origin: extra.origin,
      label: extra.label ?? '',
      created_by: extra.created_by ?? '',
      next_sync_at: new Date(),
    });
    return true;
  } catch (error) {
    if (isDuplicateKeyError(error)) return false;
    throw error;
  }
}

/** The accounts a competitor's own site or bio names, added as its sources. */
export async function attachFoundLinks(subject: Subject, links: readonly string[]): Promise<number> {
  const kept = await CompetitorSourceModel.find({ owner: subject.owner, owner_id: subject.id }).select('key removed_at').lean();
  const known = new Set(kept.map(({ key }) => key));
  const free = LIMITS.sources - kept.filter(({ removed_at }) => !removed_at).length;
  const parsed = links.map((link) => parseLink(link)).filter((link): link is ParsedLink => link !== null && link.kind !== 'REFERENCE' && !known.has(sourceKey(link)));
  const each = [...new Map(parsed.map((link) => [sourceKey(link), link])).values()];
  const added = await inSequence(each.slice(0, Math.max(0, free)), (link) => addSourceIfNew(subject, link, { origin: 'FOUND' }));
  return added.filter(Boolean).length;
}

const summaryOf = (outcome: SourceOutcome): string => [outcome.status, outcome.message, outcome.new_items > 0 ? `${outcome.new_items} new` : ''].filter(Boolean).join(' · ');

/** A failed read is a failed step, so the run says which account could not be read. */
class SourceFailed extends Error {
  constructor(readonly outcome: SourceOutcome) {
    super(outcome.message);
  }
}

async function readAsStep(run: RunContext, source: CompetitorSourceDoc, subject: Subject, settings: CompetitorSettings, now: Date): Promise<SourceOutcome> {
  const read = async () => {
    const outcome = await syncSource(source, subject, settings, now);
    if (outcome.status === 'FAILED') throw new SourceFailed(outcome);
    return outcome;
  };
  try {
    return await run.step(`source-${String(source._id)}`, `${subject.name}: ${source.label || source.handle || source.url}`, read, {
      tool: `competitor.${source.kind.toLowerCase()}`,
      summarize: summaryOf,
    });
  } catch (error) {
    if (error instanceof SourceFailed) return error.outcome;
    throw error;
  }
}

/** Which sources to read: every active one, or only those whose time has come. */
export type SyncScope = 'ALL' | 'DUE';

const sourceFilter = (subject: Subject, scope: SyncScope, settings: CompetitorSettings, now: Date) => ({
  owner: subject.owner,
  owner_id: subject.id,
  is_active: true,
  ...(settings.read_whatsapp ? {} : { kind: { $ne: 'WHATSAPP_GROUP' } }),
  ...(scope === 'DUE' ? { next_sync_at: { $lte: now } } : {}),
});

export interface SubjectOutcome {
  read: number;
  /** Read with something in it, whole or in part. */
  good: number;
  failed: number;
  new_items: number;
  attached: number;
}

/** Read one subject's sources, one after another, each as a step of the run. */
export async function syncSubject(run: RunContext, subject: Subject, scope: SyncScope, settings: CompetitorSettings, now: Date): Promise<SubjectOutcome> {
  const outcome: SubjectOutcome = { read: 0, good: 0, failed: 0, new_items: 0, attached: 0 };
  const sources = await CompetitorSourceModel.find(sourceFilter(subject, scope, settings, now)).sort({ kind: 1, _id: 1 }).lean<CompetitorSourceDoc[]>();
  const links: string[] = [];
  await inSequence(sources, async (source) => {
    if (await run.cancelled()) return;
    const done = await readAsStep(run, source, subject, settings, now);
    outcome.read += 1;
    outcome.new_items += done.new_items;
    if (done.status === 'FAILED') outcome.failed += 1;
    if (done.status === 'OK' || done.status === 'PARTIAL') outcome.good += 1;
    links.push(...done.links);
  });
  // Duncit's own accounts are chosen by a person; only a competitor's are followed from its own pages.
  if (settings.auto_attach_links && subject.owner === 'COMPETITOR') outcome.attached = await attachFoundLinks(subject, links);
  await markSynced(subject, outcome.good > 0 ? now : null);
  return outcome;
}

/** What the row says of itself after a read. With nothing read (`at` null) it keeps when it last was. */
async function markSynced(subject: Subject, at: Date | null): Promise<void> {
  const when = at ? { last_synced_at: at } : {};
  if (subject.owner === 'OWN') {
    await CompetitorBusinessModel.updateOne({ _id: subject.id }, { $set: when });
    return;
  }
  const mine = { owner: 'COMPETITOR', owner_id: subject.id, removed_at: null };
  const [source_count, failing_sources, logo] = await Promise.all([
    CompetitorSourceModel.countDocuments(mine),
    CompetitorSourceModel.countDocuments({ ...mine, is_active: true, status: 'FAILED' }),
    CompetitorSourceModel.findOne({ ...mine, 'profile.picture_url': { $nin: ['', null] } }).sort({ last_synced_at: -1 }).select('profile').lean<{ profile?: { picture_url?: string } }>(),
  ]);
  const logo_url = logo?.profile?.picture_url;
  await CompetitorModel.updateOne({ _id: subject.id }, { $set: { ...when, source_count, failing_sources, ...(logo_url ? { logo_url } : {}) } });
}
