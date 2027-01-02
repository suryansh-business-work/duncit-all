import { displayFrom, userDisplayMap } from '@modules/access/user/user.display';
import { PodMessageModel } from './chat.model';
import { blockedPeerIds, type ChatRoomRef } from './chat.access';

/** A room's newest line, as the chat list previews it. */
export interface LastLine {
  at: Date;
  text: string;
  type: string;
  /** Who wrote it; null for a system line or a deleted account. */
  sender: string | null;
}

interface LastRow {
  _id: string;
  at: Date;
  text?: string | null;
  type: string;
  user_id: string;
}

/**
 * The newest line the viewer may see in each room of a kind: removed lines and
 * lines from anyone blocked either way never preview. One aggregation over the
 * rooms' (id, createdAt) index and one name lookup, whatever the number of
 * rooms.
 */
export async function lastLines(
  userId: string,
  kind: ChatRoomRef['kind'],
  roomIds: ReadonlyArray<string>
): Promise<Map<string, LastLine>> {
  if (roomIds.length === 0) return new Map();
  const field = kind === 'POD' ? 'pod_id' : 'club_id';
  const blocked = await blockedPeerIds(userId);
  const rows = await PodMessageModel.aggregate<LastRow>([
    {
      $match: {
        [field]: { $in: [...roomIds] },
        deleted: false,
        ...(blocked.size > 0 ? { user_id: { $nin: [...blocked] } } : {}),
      },
    },
    { $sort: { [field]: 1, createdAt: -1 } },
    {
      $group: {
        _id: `$${field}`,
        at: { $first: '$createdAt' },
        text: { $first: '$text' },
        type: { $first: '$type' },
        user_id: { $first: '$user_id' },
      },
    },
  ]);
  const names = await userDisplayMap(rows.filter((r) => r.type !== 'SYSTEM').map((r) => r.user_id));
  return new Map(
    rows.map((row) => [
      String(row._id),
      {
        at: row.at,
        text: row.text ?? '',
        type: row.type,
        sender: row.type === 'SYSTEM' ? null : displayFrom(names, row.user_id).name || null,
      },
    ])
  );
}
