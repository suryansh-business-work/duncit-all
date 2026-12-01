import type { Types } from 'mongoose';
import { chunks } from '@utils/chunks';
import { inSequence } from '@utils/in-sequence';
import { AudienceMemberModel, type AudienceMemberType } from './audienceMember.model';

/** The stored membership of a FIXED or GROWING list, and the removals of a CRM list. */

export interface MemberRef {
  entity_type: AudienceMemberType;
  entity_id: Types.ObjectId;
}

/** How many members one write carries. */
const BATCH = 1000;

async function idsWhere(filter: Record<string, unknown>): Promise<Types.ObjectId[]> {
  const rows = await AudienceMemberModel.find(filter).select('entity_id').lean<{ entity_id: Types.ObjectId }[]>();
  return rows.map((row) => row.entity_id);
}

export const audienceMemberService = {
  /** Put these in a list. Somebody already in it stays as they were. */
  async add(listId: Types.ObjectId, members: readonly MemberRef[]): Promise<void> {
    for (let at = 0; at < members.length; at += BATCH) {
      await AudienceMemberModel.bulkWrite(
        members.slice(at, at + BATCH).map((member) => ({
          updateOne: {
            filter: { list_id: listId, entity_type: member.entity_type, entity_id: member.entity_id },
            update: { $setOnInsert: { list_id: listId, entity_type: member.entity_type, entity_id: member.entity_id } },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
  },

  /** The ids of one kind of member a list holds. */
  ids(listId: Types.ObjectId, entityType: AudienceMemberType): Promise<Types.ObjectId[]> {
    return idsWhere({ list_id: listId, entity_type: entityType, removed: { $ne: true } });
  },

  /** The ids of one kind that were removed from a list by hand. */
  removedIds(listId: Types.ObjectId, entityType: AudienceMemberType): Promise<Types.ObjectId[]> {
    return idsWhere({ list_id: listId, entity_type: entityType, removed: true });
  },

  /** Take these out of a list for good: kept as a mark, so filters or a sync cannot bring them back. */
  async remove(listId: Types.ObjectId, members: readonly MemberRef[]): Promise<void> {
    await inSequence(chunks(members, BATCH), (batch) =>
      AudienceMemberModel.bulkWrite(
        batch.map((member) => ({
          updateOne: {
            filter: { list_id: listId, entity_type: member.entity_type, entity_id: member.entity_id },
            update: { $set: { removed: true } },
            upsert: true,
          },
        })),
        { ordered: false }
      )
    );
  },

  async holds(listId: Types.ObjectId, entityType: AudienceMemberType, entityId: Types.ObjectId): Promise<boolean> {
    return Boolean(await AudienceMemberModel.exists({ list_id: listId, entity_type: entityType, entity_id: entityId, removed: { $ne: true } }));
  },

  async clear(listId: Types.ObjectId): Promise<void> {
    await AudienceMemberModel.deleteMany({ list_id: listId });
  },
};
