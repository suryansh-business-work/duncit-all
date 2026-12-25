import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { BUCKETS, NOTETAKER_ADMIN_ROLES, type NotetakerBucket, type NotetakerSource } from '../notetaker.constants';
import { NotetakerMeetingModel, type LeanNotetakerMeeting } from '../notetaker.model';
import { assertAnySource, assertSource, seesAll, visibleFilter } from '../notetaker.access';
import { notetakerService } from '../notetaker.service';
import { notetakerCalendar } from '../notetaker.calendar';
import { notetakerHealth } from '../notetaker.health';
import { workerUnavailableReason } from '../notetaker.worker.client';
import { notetakerDeliveryService, toDeliveryView } from '../notetaker.delivery.service';
import { notetakerSettingsService } from '../notetakerSettings.service';
import { meetingLines, searchLines } from '../notetaker.transcript';
import { openRecording, recordingParts } from '../notetaker.recording';
import { exportMeeting, toView } from '../notetaker.view';

const TABLE: TableEntityConfig = {
  searchFields: ['title', 'link.label', 'owner_name'],
  sortFields: { created_at: 'created_at', scheduled_at: 'scheduled_at', title: 'title', status: 'status', duration_seconds: 'duration_seconds' },
  filterFields: { status: { type: 'enum' }, owner_name: { type: 'string' }, language: { type: 'enum' } },
  defaultSort: { created_at: -1 },
};

/** The activity log, which a list row never shows (notes stay whole: their lists are non-null). */
const ROW_PROJECTION = { events: 0 } as const;

async function availability(ctx: GraphQLContext, source: NotetakerSource) {
  const user = requireAuth(ctx);
  assertSource(user, source);
  const [{ settings, row, on }, calendar] = await Promise.all([notetakerSettingsService.source(source), notetakerCalendar.get(user.id)]);
  let reason = '';
  if (!settings.enabled) reason = 'The Notetaker is switched off. Ask Tech to switch it on.';
  // Join now and Schedule follow this flag, in every portal and the app: with no worker answering they stay off, and say why.
  else if (row.enabled) reason = await workerUnavailableReason();
  else reason = 'The Notetaker is switched off for this console. Ask Tech to switch it on.';
  return {
    enabled: on && reason === '',
    reason,
    bot_name: row.bot_name,
    calendar_connected: !!calendar,
    calendar_email: calendar?.email ?? '',
    calendar_auto_join: !!calendar?.auto_join_sources.includes(source),
    sees_all: seesAll(user, source),
  };
}

type Ctx = GraphQLContext;
type Id = { id: string };

const settingsView = (settings: Awaited<ReturnType<typeof notetakerSettingsService.get>>) => ({ ...settings, updated_at: settings.updated_at?.toISOString() ?? null });
export const notetakerResolvers = {
  NotetakerMeeting: {
    has_recording: async (meeting: Pick<LeanNotetakerMeeting, 'segments' | 'shared_from'>) => (await recordingParts(meeting)).length > 0,
  },
  Query: {
    async notetakerMeetingsTable(_: unknown, args: { source: NotetakerSource; bucket?: NotetakerBucket | null; link_entity_id?: string | null; query?: TableQueryInput | null }, ctx: Ctx) {
      const user = requireAuth(ctx);
      const base: Record<string, unknown> = await visibleFilter(user, args.source);
      if (args.bucket) base.status = { $in: BUCKETS[args.bucket] };
      if (args.link_entity_id) base['link.entity_id'] = args.link_entity_id;
      const { docs, total, page, page_size } = await runTableQuery<{ toObject(): LeanNotetakerMeeting }>(NotetakerMeetingModel, base, args.query, TABLE, { projection: ROW_PROJECTION });
      return { rows: docs.map((doc) => toView({ ...doc.toObject(), events: [] })), total, page, page_size };
    },
    async notetakerMeeting(_: unknown, args: Id, ctx: Ctx) {
      return toView(await notetakerService.read(requireAuth(ctx), args.id));
    },
    async notetakerTranscript(_: unknown, args: Id & { search?: string | null }, ctx: Ctx) {
      const meeting = await notetakerService.read(requireAuth(ctx), args.id);
      return searchLines(await meetingLines(meeting), args.search);
    },
    async notetakerExport(_: unknown, args: Id & { format: 'MARKDOWN' | 'TEXT' }, ctx: Ctx) {
      const meeting = await notetakerService.read(requireAuth(ctx), args.id);
      return exportMeeting(meeting, await meetingLines(meeting), args.format);
    },
    notetakerAvailability: (_: unknown, args: { source: NotetakerSource }, ctx: Ctx) => availability(ctx, args.source),
    async notetakerDeliveries(_: unknown, args: { meeting_id: string }, ctx: Ctx) {
      return (await notetakerDeliveryService.list(requireAuth(ctx), args.meeting_id)).map(toDeliveryView);
    },
    async notetakerSettings(_: unknown, __: unknown, ctx: Ctx) {
      requireRole(ctx, NOTETAKER_ADMIN_ROLES);
      return settingsView(await notetakerSettingsService.get());
    },
    notetakerHealth(_: unknown, __: unknown, ctx: Ctx) {
      requireRole(ctx, NOTETAKER_ADMIN_ROLES);
      return notetakerHealth();
    },
  },
  Mutation: {
    async scheduleNotetakerMeeting(_: unknown, args: { input: unknown }, ctx: Ctx) {
      return toView(await notetakerService.schedule(requireAuth(ctx), args.input));
    },
    joinNotetakerNow: async (_: unknown, args: Id, ctx: Ctx) => toView(await notetakerService.joinNow(requireAuth(ctx), args.id)),
    stopNotetakerMeeting: async (_: unknown, args: Id, ctx: Ctx) => toView(await notetakerService.stop(requireAuth(ctx), args.id)),
    cancelNotetakerMeeting: async (_: unknown, args: Id, ctx: Ctx) => toView(await notetakerService.cancel(requireAuth(ctx), args.id)),
    retryNotetakerMeeting: async (_: unknown, args: Id, ctx: Ctx) => toView(await notetakerService.retry(requireAuth(ctx), args.id)),
    regenerateNotetakerNotes: async (_: unknown, args: Id, ctx: Ctx) => toView(await notetakerService.regenerate(requireAuth(ctx), args.id)),
    updateNotetakerNotes: async (_: unknown, args: Id & { notes: unknown }, ctx: Ctx) => toView(await notetakerService.updateNotes(requireAuth(ctx), args.id, args.notes)),
    reviewNotetakerNotes: async (_: unknown, args: Id & { save_to_crm: boolean }, ctx: Ctx) => toView(await notetakerService.review(requireAuth(ctx), args.id, args.save_to_crm)),
    retryNotetakerDelivery: async (_: unknown, args: Id, ctx: Ctx) => toDeliveryView(await notetakerDeliveryService.retry(requireAuth(ctx), args.id)),
    cancelNotetakerDelivery: async (_: unknown, args: Id, ctx: Ctx) => toDeliveryView(await notetakerDeliveryService.cancel(requireAuth(ctx), args.id)),
    openNotetakerRecording: (_: unknown, args: Id & { download: boolean }, ctx: Ctx) => openRecording(requireAuth(ctx), args.id, args.download),
    deleteNotetakerMeeting: (_: unknown, args: Id, ctx: Ctx) => notetakerService.remove(requireAuth(ctx), args.id),
    connectNotetakerCalendar(_: unknown, args: { source: NotetakerSource }, ctx: Ctx) {
      const user = requireAuth(ctx);
      assertSource(user, args.source);
      return notetakerCalendar.connectUrl(user.id, user.email, args.source);
    },
    disconnectNotetakerCalendar(_: unknown, __: unknown, ctx: Ctx) {
      const user = requireAuth(ctx);
      assertAnySource(user);
      return notetakerCalendar.disconnect(user.id);
    },
    async setNotetakerCalendarAutoJoin(_: unknown, args: { source: NotetakerSource; enabled: boolean }, ctx: Ctx) {
      const user = requireAuth(ctx);
      assertSource(user, args.source);
      await notetakerCalendar.setAutoJoin(user.id, args.source, args.enabled);
      return availability(ctx, args.source);
    },
    syncNotetakerCalendar(_: unknown, args: { source: NotetakerSource }, ctx: Ctx) {
      const user = requireAuth(ctx);
      assertSource(user, args.source);
      return notetakerCalendar.syncNow(user.id);
    },
    async updateNotetakerSettings(_: unknown, args: { input: unknown }, ctx: Ctx) {
      const user = requireRole(ctx, NOTETAKER_ADMIN_ROLES);
      return settingsView(await notetakerSettingsService.update(args.input, user.id));
    },
  },
};
