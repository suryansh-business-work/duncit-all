import { OpenWaEventModel } from './openwa.model';
import type { HistoryMessage } from './openwa.history-map';

/**
 * Reactions and delivery ticks are not part of a history read: WhatsApp reports them as events. The
 * gateway delivers those to Duncit's webhook (openwa.events.ts), so a history answer is completed from
 * the stored events in one query, never one gateway call per message.
 *
 * `message.reaction` carries one sender's emoji ('' when taken back) and, when the gateway knows it,
 * `reactions`, the whole set after the change, which replaces what came before. `message.ack` and
 * `message.receipt` carry the latest status (sent, delivered, read, played).
 */

interface StoredEvent {
  event: string;
  /** Never null here: the query asks for these message ids. */
  message_id: string;
  occurred_at: Date;
  data_json: string;
}

const EVENTS = ['message.reaction', 'message.ack', 'message.receipt'] as const;

function parse(json: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(json);
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function applyReaction(set: Map<string, string>, data: Record<string, unknown>): void {
  if (data.reactions && typeof data.reactions === 'object') {
    set.clear();
    for (const [sender, emoji] of Object.entries(data.reactions as Record<string, unknown>)) {
      if (typeof emoji === 'string' && emoji) set.set(sender, emoji);
    }
    return;
  }
  const sender = typeof data.senderId === 'string' ? data.senderId : null;
  if (!sender) return;
  if (typeof data.reaction === 'string' && data.reaction) set.set(sender, data.reaction);
  else set.delete(sender);
}

/** The messages with the reactions and latest delivery status their events tell. */
export async function withEventDetails(messages: HistoryMessage[]): Promise<HistoryMessage[]> {
  const ids = [...new Set(messages.map((m) => m.id).filter(Boolean))];
  if (ids.length === 0) return messages;
  const events = await OpenWaEventModel.find({ message_id: { $in: ids }, event: { $in: EVENTS } })
    .sort({ occurred_at: 1, _id: 1 })
    .select('event message_id occurred_at data_json')
    .lean<StoredEvent[]>();
  const reactions = new Map<string, Map<string, string>>();
  const status = new Map<string, string>();
  for (const event of events) {
    const id = event.message_id;
    const data = parse(event.data_json);
    if (event.event === 'message.reaction') {
      const set = reactions.get(id) ?? new Map<string, string>();
      applyReaction(set, data);
      reactions.set(id, set);
    } else if (typeof data.status === 'string') {
      status.set(id, data.status);
    }
  }
  return messages.map((m) => ({
    ...m,
    delivery_status: status.get(m.id) ?? m.delivery_status,
    reactions: [...(reactions.get(m.id) ?? new Map<string, string>())].map(([sender_id, emoji]) => ({ emoji, sender_id })),
  }));
}
