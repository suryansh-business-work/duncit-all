import { isObjectIdOrHexString } from 'mongoose';
import { actorOfViewer, type StrategicViewer } from './strategic.access';
import { STRATEGIC_LIMITS } from './strategic.constants';
import { badInput, notFound } from './strategic.config';
import { entitiesByIds } from './strategic.entities';
import { StrategicShortlistModel, type StrategicEntityDoc, type StrategicShortlistDoc } from './strategic.model';
import { auditFor, seenEntity } from './strategic.service';
import { entityView } from './strategic.view';

/** Results picked out for onboarding: a named list around one anchor. */

const NAME_LENGTH = 120;
const NOTE_LENGTH = 1000;

export interface ShortlistInput {
  id?: string | null;
  name: string;
  anchor_id: string;
  entity_ids: readonly string[];
  note?: string | null;
}

async function views(rows: readonly StrategicShortlistDoc[]) {
  const entities = new Map((await entitiesByIds(rows.flatMap((row) => row.entity_ids))).map((entity) => [String(entity._id), entity]));
  return rows.map((row) => ({
    id: String(row._id),
    name: row.name,
    anchor_id: row.anchor_id,
    note: row.note,
    entities: row.entity_ids
      .map((id) => entities.get(id))
      .filter((entity): entity is StrategicEntityDoc => entity !== undefined)
      .map((entity) => entityView(entity)),
    created_by: row.created_by?.name ?? '',
    created_at: row.created_at.toISOString(),
  }));
}

function checkedList(input: ShortlistInput) {
  const name = input.name.trim().slice(0, NAME_LENGTH);
  if (!name) throw badInput('Give the shortlist a name.');
  const entity_ids = [...new Set(input.entity_ids)];
  if (entity_ids.length === 0 || entity_ids.length > STRATEGIC_LIMITS.shortlist) throw badInput(`A shortlist holds 1 to ${STRATEGIC_LIMITS.shortlist} records.`);
  return { name, anchor_id: input.anchor_id, entity_ids, note: (input.note ?? '').trim().slice(0, NOTE_LENGTH) };
}

async function write(set: ReturnType<typeof checkedList>, id: string | null, viewer: StrategicViewer): Promise<StrategicShortlistDoc> {
  if (!id) return (await StrategicShortlistModel.create({ ...set, created_by: await actorOfViewer(viewer) })).toObject() as unknown as StrategicShortlistDoc;
  const row = isObjectIdOrHexString(id) ? await StrategicShortlistModel.findOneAndUpdate({ _id: id, anchor_id: set.anchor_id }, { $set: set }, { new: true }).lean<StrategicShortlistDoc>() : null;
  if (!row) throw notFound('Shortlist');
  return row;
}

export const shortlistService = {
  async list(viewer: StrategicViewer, anchorId: string) {
    await seenEntity(viewer, anchorId);
    return views(await StrategicShortlistModel.find({ anchor_id: anchorId }).sort({ created_at: -1 }).limit(100).lean<StrategicShortlistDoc[]>());
  },

  async save(viewer: StrategicViewer, input: ShortlistInput) {
    const set = checkedList(input);
    await Promise.all([set.anchor_id, ...set.entity_ids].map((id) => seenEntity(viewer, id)));
    const row = await write(set, input.id ?? null, viewer);
    await auditFor(viewer, { action: 'SAVE_SHORTLIST', entity_id: set.anchor_id, detail: `${set.name}: ${set.entity_ids.length}` });
    return (await views([row]))[0];
  },

  async remove(viewer: StrategicViewer, id: string): Promise<boolean> {
    const row = isObjectIdOrHexString(id) ? await StrategicShortlistModel.findByIdAndDelete(id).lean<StrategicShortlistDoc>() : null;
    if (!row) throw notFound('Shortlist');
    await auditFor(viewer, { action: 'DELETE_SHORTLIST', entity_id: row.anchor_id, detail: row.name });
    return true;
  },
};
