import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { assertAnyCameraEnabled } from '@modules/venues/venueCamera/venueCamera.flags';
import { requireVenueActor } from '@modules/venues/venueDevice/venueDevice.actor';
import { idField, iso, parseInput, recordSmartAudit } from '@modules/venues/venueDevice/venueSmart.shared';
import { logs } from '@observability/log';
import { LIVE_LOG, VENUE_LIVE_DEFAULT_MODE, VENUE_LIVE_MODES, VENUE_LIVE_MODE_NAMES, type VenueLiveMode } from './venueLive.constants';
import { venueLiveHub } from './venueLive.hub';
import { VenueLiveSettingsModel, type IVenueLiveSettings } from './venueLiveSettings.model';

/** How a venue's live camera pictures may travel: read and chosen by the owner, a manager device or Duncit staff. */

type Session = string | null | undefined;

const modeSchema = z.enum(VENUE_LIVE_MODES, { error: 'Choose how live pictures travel' });

const settingsOf = (venueId: string) =>
  VenueLiveSettingsModel.findOne({ venue_id: venueId }).lean<Pick<IVenueLiveSettings, 'mode' | 'changed_by' | 'updated_at'>>();

export const liveModeOf = async (venueId: string): Promise<VenueLiveMode> => (await settingsOf(venueId))?.mode ?? VENUE_LIVE_DEFAULT_MODE;

export const venueLiveService = {
  async settings(ctx: GraphQLContext, venueIdRaw: unknown, session: Session) {
    await assertAnyCameraEnabled();
    const actor = await requireVenueActor(ctx, parseInput(idField('Choose a venue'), venueIdRaw), session, 'MANAGE_CAMERAS');
    const saved = await settingsOf(actor.venueId);
    return {
      venue_id: actor.venueId,
      mode: saved?.mode ?? VENUE_LIVE_DEFAULT_MODE,
      changed_by: saved?.changed_by ?? '',
      updated_at: iso(saved?.updated_at),
    };
  },

  async setMode(ctx: GraphQLContext, venueIdRaw: unknown, modeRaw: unknown, session: Session) {
    await assertAnyCameraEnabled();
    const venueId = parseInput(idField('Choose a venue'), venueIdRaw);
    const mode = parseInput(modeSchema, modeRaw);
    const actor = await requireVenueActor(ctx, venueId, session, 'MANAGE_CAMERAS');
    const before = await VenueLiveSettingsModel.findOneAndUpdate(
      { venue_id: actor.venueId },
      { $set: { mode, changed_by: actor.label } },
      { upsert: true, new: false }
    ).lean<Pick<IVenueLiveSettings, 'mode'>>();
    venueLiveHub.setMode(actor.venueId, mode);
    const old = before?.mode ?? VENUE_LIVE_DEFAULT_MODE;
    if (old !== mode) {
      logs.server.info(LIVE_LOG, 'mode', { venueId: actor.venueId, mode, by: actor.kind });
      await recordSmartAudit(new Types.ObjectId(actor.venueId), 'live_view', VENUE_LIVE_MODE_NAMES[old], VENUE_LIVE_MODE_NAMES[mode]);
    }
    return venueLiveService.settings(ctx, venueId, session);
  },
};
