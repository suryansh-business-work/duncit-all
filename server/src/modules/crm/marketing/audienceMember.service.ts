import type { Types } from 'mongoose';
import { AudienceMemberModel, type AudienceMemberType } from './audienceMember.model';

/** The stored membership of a FIXED or GROWING list. */

export interface MemberRef {
  entity_type: AudienceMemberType;
  entity_id: Types.ObjectId;
}

/** How many members one write carries. */
const BATCH = 1000;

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
  async ids(listId: Types.ObjectId, entityType: AudienceMemberType): Promise<Types.ObjectId[]> {
    const rows = await AudienceMemberModel.find({ list_id: listId, entity_type: entityType })
      .select('entity_id')
      .lean<{ entity_id: Types.ObjectId }[]>();
    return rows.map((row) => row.entity_id);
  },

  async holds(listId: Types.ObjectId, entityType: AudienceMemberType, entityId: Types.ObjectId): Promise<boolean> {
    return Boolean(await AudienceMemberModel.exists({ list_id: listId, entity_type: entityType, entity_id: entityId }));
  },

  async clear(listId: Types.ObjectId): Promise<void> {
    await AudienceMemberModel.deleteMany({ list_id: listId });
  },
};
