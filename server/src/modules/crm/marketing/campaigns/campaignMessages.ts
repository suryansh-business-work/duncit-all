import type { EngineDoc, EngineRow, MessageEngine } from './campaignEngine';
import { refreshCounts } from './campaignEngine';
import { bad, notFound } from './campaign.input';

/** Stopping, carrying on and calling off a message campaign: the same for email and WhatsApp. */

type AnyEngine = MessageEngine<EngineDoc, EngineRow>;

/** Move a campaign from one of these states to another, or say why it cannot be. */
async function move(engine: AnyEngine, campaignId: string, from: readonly string[], set: Record<string, unknown>, refusal: string): Promise<void> {
  const moved = await engine.campaigns.updateOne({ campaign_id: campaignId, status: { $in: [...from] } }, { $set: set });
  if (moved.matchedCount > 0) return;
  if (!(await engine.campaigns.exists({ campaign_id: campaignId }))) throw notFound();
  throw bad(refusal);
}

/** Stop part-way. The message on its way out now still goes; nobody after it does. */
export const pauseMessages = (engine: AnyEngine, campaignId: string) =>
  move(engine, campaignId, ['SENDING'], { status: 'PAUSED', hold_until: null, hold_reason: '' }, 'Only a campaign that is going out can be paused');

/** Carry on with whoever is left. */
export const resumeMessages = (engine: AnyEngine, campaignId: string) =>
  move(engine, campaignId, ['PAUSED'], { status: 'SENDING', error: null }, 'Only a paused campaign can be resumed');

/** Call it off: whoever has not been written to never is. */
export async function cancelMessages(engine: AnyEngine, campaignId: string): Promise<void> {
  await move(
    engine,
    campaignId,
    ['SCHEDULED', 'SENDING', 'PAUSED'],
    { status: 'CANCELLED', hold_until: null, hold_reason: '', sent_at: new Date() },
    'Only a campaign that has not finished can be cancelled'
  );
  await engine.rows.updateMany({ campaign_id: campaignId, status: 'PENDING' }, { $set: { status: 'SKIPPED', reason_code: 'CANCELLED' } });
  await refreshCounts(engine, campaignId);
}

const REMOVABLE: ReadonlySet<string> = new Set(['DRAFT', 'CANCELLED', 'FAILED']);

/** Delete a campaign that reached nobody. One that did is part of people's history, and stays. */
export async function removeMessages(engine: AnyEngine, campaignId: string): Promise<void> {
  const doc = await engine.campaigns.findOne({ campaign_id: campaignId }).lean<EngineDoc>();
  if (!doc) throw notFound();
  if (!REMOVABLE.has(doc.status) || doc.sent_count > 0) throw bad('A campaign that reached somebody is kept. Only one that reached nobody can be deleted.');
  await engine.campaigns.deleteOne({ _id: doc._id });
  await engine.rows.deleteMany({ campaign_id: campaignId });
}
