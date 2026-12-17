import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { requireVenueActor } from '@modules/venues/venueDevice/venueDevice.actor';
import { idField, instantField, isDuplicateKey, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { logs } from '@observability/log';
import { getAppTimeZone } from '@utils/app-time';
import { BATCH_ID_PATTERN, CAMERA_LOG, FOOTFALL_BATCH_MAX, GAP_MAX_HOURS, INSIGHT_RANGE_MAX_DAYS } from './venueCamera.constants';
import { footfallEventSchema, reportedAt, reportingSource } from './venueCamera.reporting';
import { VenueCameraSourceModel } from './venueCameraSource.model';
import { VenueFootfallBatchModel, VenueFootfallHourModel, VenueStreamGapModel, type IVenueFootfallBatch } from './venueFootfall.model';

/**
 * Doorway counts. A device sends what it counted in named batches; a batch
 * sent twice (an offline phone replaying) counts once. Only the device holding
 * a source's counter may count it.
 */

type Session = string | null | undefined;
const HOUR_MS = 3_600_000;

const batchSchema = z.object({
  batch_id: z.string({ error: 'Name the batch' }).trim().regex(BATCH_ID_PATTERN, { error: 'Name the batch with 8 to 64 letters, numbers, - or _' }),
  events: z
    .array(footfallEventSchema)
    .min(1, { error: 'Send at least one count' })
    .max(FOOTFALL_BATCH_MAX, { error: `Send at most ${FOOTFALL_BATCH_MAX} counts at once` }),
});

const gapSchema = z
  .object({ from: reportedAt('the gap start'), to: reportedAt('the gap end') })
  .refine((gap) => gap.to > gap.from && gap.to.getTime() - gap.from.getTime() <= GAP_MAX_HOURS * HOUR_MS, {
    error: `A gap ends after it starts and lasts at most ${GAP_MAX_HOURS} hours`,
    path: ['to'],
  });

const zoneSchema = z
  .string()
  .trim()
  .refine(
    (zone) => {
      try {
        Intl.DateTimeFormat('en', { timeZone: zone });
        return true;
      } catch {
        return false;
      }
    },
    { error: 'Choose a valid time zone' }
  )
  .nullish();

export const rangeSchema = z
  .object({ venue_id: idField('Choose a venue'), from: instantField('Choose the start'), to: instantField('Choose the end') })
  .refine((range) => range.to > range.from && range.to.getTime() - range.from.getTime() <= INSIGHT_RANGE_MAX_DAYS * 24 * HOUR_MS, {
    error: `Choose a range of at most ${INSIGHT_RANGE_MAX_DAYS} days that ends after it starts`,
    path: ['to'],
  });

/**
 * Counts are stored in 15-minute slots: every time zone is a whole number of
 * quarter hours from UTC (India is +5:30), so a slot never straddles a local
 * hour or midnight, and a read can add slots up into the hours of any zone.
 */
const SLOT_MS = 15 * 60_000;
const slotOf = (at: Date) => new Date(Math.floor(at.getTime() / SLOT_MS) * SLOT_MS);

/** The start of the local hour (in `zone`) that holds `at`. */
const localHourOf = (at: Date, zone: string) => fromZonedTime(formatInTimeZone(at, zone, "yyyy-MM-dd'T'HH':00:00'"), zone);

function bucket(events: readonly { at: Date; direction: 'IN' | 'OUT' }[]) {
  const hours = new Map<number, { hour: Date; in: number; out: number }>();
  for (const event of events) {
    const hour = slotOf(event.at);
    const row = hours.get(hour.getTime()) ?? { hour, in: 0, out: 0 };
    if (event.direction === 'IN') row.in += 1;
    else row.out += 1;
    hours.set(hour.getTime(), row);
  }
  return [...hours.values()];
}

async function addToHour(venueId: Types.ObjectId, sourceId: Types.ObjectId, row: { hour: Date; in: number; out: number }) {
  const write = () =>
    VenueFootfallHourModel.updateOne({ source_id: sourceId, hour: row.hour }, { $inc: { in: row.in, out: row.out }, $setOnInsert: { venue_id: venueId } }, { upsert: true });
  // Two batches can race to create the same hour; the loser adds to the winner's row.
  await write().catch((error: unknown) => {
    if (isDuplicateKey(error)) return write();
    throw error;
  });
}

/** Add each of the batch's hours not added yet, marking each as it goes, so a retry never adds an hour twice. */
async function applyBatch(batch: IVenueFootfallBatch) {
  const done = new Set(batch.applied_hours.map((hour) => hour.getTime()));
  for (const row of batch.hours) {
    if (done.has(row.hour.getTime())) continue;
    await addToHour(batch.venue_id, batch.source_id, row);
    await VenueFootfallBatchModel.updateOne({ _id: batch._id }, { $addToSet: { applied_hours: row.hour } });
  }
}

/** The sources a footfall read sums: the one asked for, else the primary entry cameras (all entry cameras when none is primary). */
async function countedSources(venueId: Types.ObjectId, sourceRaw: unknown): Promise<Types.ObjectId[]> {
  if (sourceRaw) return [new Types.ObjectId(parseInput(idField('Choose a camera'), sourceRaw))];
  const entries = await VenueCameraSourceModel.find({ venue_id: venueId, purpose: 'ENTRY', active: true }).select('primary_entry').lean();
  const primaries = entries.filter((entry) => entry.primary_entry);
  return (primaries.length > 0 ? primaries : entries).map((entry) => entry._id);
}

function startOfDayIn(zone: string, now: Date): Date {
  return fromZonedTime(`${formatInTimeZone(now, zone, 'yyyy-MM-dd')}T00:00:00`, zone);
}

export const venueFootfallService = {
  /** A camera device's counts. Answers how many it added, or that the batch was already counted. */
  async record(session: Session, sourceRaw: unknown, batchIdRaw: unknown, eventsRaw: unknown) {
    const input = parseInput(batchSchema, { batch_id: batchIdRaw, events: eventsRaw });
    const { source, deviceId } = await reportingSource(session, sourceRaw, 'ENTRY');
    const hours = bucket(input.events);
    const totals = { in: hours.reduce((sum, row) => sum + row.in, 0), out: hours.reduce((sum, row) => sum + row.out, 0) };
    let batch: IVenueFootfallBatch;
    let duplicate = false;
    try {
      batch = await VenueFootfallBatchModel.create({ venue_id: source.venue_id, source_id: source._id, batch_id: input.batch_id, device_id: deviceId, hours, ...totals });
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      duplicate = true;
      batch = await VenueFootfallBatchModel.findOne({ source_id: source._id, batch_id: input.batch_id }).orFail();
    }
    await applyBatch(batch);
    logs.server.info(CAMERA_LOG, 'footfall', { venueId: source.venue_id.toHexString(), sourceId: source._id.toHexString(), in: batch.in, out: batch.out, duplicate });
    return { accepted: !duplicate, duplicate, in: batch.in, out: batch.out };
  },

  /** A camera device says its stream was down from → to: counts in those hours may be short. A retry is the same row. */
  async reportGap(session: Session, sourceRaw: unknown, fromRaw: unknown, toRaw: unknown) {
    const gap = parseInput(gapSchema, { from: fromRaw, to: toRaw });
    const { source, deviceId } = await reportingSource(session, sourceRaw, 'ENTRY');
    await VenueStreamGapModel.updateOne(
      { source_id: source._id, from: gap.from },
      { $max: { to: gap.to }, $setOnInsert: { venue_id: source.venue_id, device_id: deviceId } },
      { upsert: true }
    );
    return true;
  },

  /** In and out over a range, by hour; people inside now (today's in minus out, never below 0); the busiest hour; and the gaps. */
  async read(ctx: GraphQLContext, input: { venue_id: unknown; source_id?: unknown; from: unknown; to: unknown; tz?: unknown }, session: Session) {
    const range = parseInput(rangeSchema, input);
    const zone = parseInput(zoneSchema, input.tz) || getAppTimeZone();
    const actor = await requireVenueActor(ctx, range.venue_id, session, 'VIEW_INSIGHTS');
    const venueId = new Types.ObjectId(actor.venueId);
    const sources = await countedSources(venueId, input.source_id);
    const now = new Date();
    const today = startOfDayIn(zone, now);
    const [rows, todayRows, gaps] = await Promise.all([
      VenueFootfallHourModel.find({ venue_id: venueId, source_id: { $in: sources }, hour: { $gte: slotOf(range.from), $lt: range.to } }).lean(),
      VenueFootfallHourModel.find({ venue_id: venueId, source_id: { $in: sources }, hour: { $gte: today } }).lean(),
      VenueStreamGapModel.find({ venue_id: venueId, source_id: { $in: sources }, from: { $lt: range.to }, to: { $gt: range.from } }).sort({ from: 1 }).lean(),
    ]);
    const byHour = new Map<number, { hour: Date; in: number; out: number }>();
    for (const row of rows) {
      const hour = localHourOf(row.hour, zone);
      const entry = byHour.get(hour.getTime()) ?? { hour, in: 0, out: 0 };
      entry.in += row.in;
      entry.out += row.out;
      byHour.set(hour.getTime(), entry);
    }
    const hourly = [...byHour.values()]
      .sort((a, b) => a.hour.getTime() - b.hour.getTime())
      .map((row) => ({ hour: row.hour.toISOString(), local_hour: Number(formatInTimeZone(row.hour, zone, 'H')), in: row.in, out: row.out }));
    const peak = hourly.reduce<(typeof hourly)[number] | null>((best, row) => (best === null || row.in > best.in ? row : best), null);
    const todayIn = todayRows.reduce((sum, row) => sum + row.in, 0);
    const todayOut = todayRows.reduce((sum, row) => sum + row.out, 0);
    return {
      total_in: hourly.reduce((sum, row) => sum + row.in, 0),
      total_out: hourly.reduce((sum, row) => sum + row.out, 0),
      inside_now: Math.max(0, todayIn - todayOut),
      hourly,
      peak_hour: peak,
      gaps: gaps.map((gap) => ({ source_id: gap.source_id.toHexString(), from: gap.from.toISOString(), to: gap.to.toISOString() })),
      stale: gaps.length > 0,
      time_zone: zone,
      source_ids: sources.map((id) => id.toHexString()),
    };
  },
};
