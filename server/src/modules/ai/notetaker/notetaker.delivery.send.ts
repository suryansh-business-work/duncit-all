/**
 * The sender: each tick takes the messages that are due, one at a time, and sends them on their channel.
 * A message is claimed before it is sent (two ticks never send it twice), tried up to MAX_ATTEMPTS times with
 * a pause between, and then left FAILED with the reason for a person to retry. A rule that was switched off,
 * or a meeting that is gone, cancels what was still waiting. The transcript is never part of a message.
 */
import { logs } from '@observability/log';
import { buildMom } from './notetaker.mom';
import { sendByEmail, sendBySlack, sendByWhatsapp } from './notetaker.delivery.channels';
import { meetingLink } from './notetaker.delivery.plan';
import { event } from './notetaker.events';
import { NotetakerMeetingModel, type LeanNotetakerMeeting } from './notetaker.model';
import { NotetakerDeliveryModel, type LeanNotetakerDelivery } from './notetakerDelivery.model';
import { notetakerSettingsService } from './notetakerSettings.service';

export const MAX_ATTEMPTS = 3;
const BATCH = 25;
const RETRY_PAUSE_MS = 5 * 60_000;
const STUCK_MS = 10 * 60_000;

type Outcome = { status: 'SENT' } | { status: 'CANCELLED' | 'SKIPPED'; reason: string };

/** Messages a crashed server left in SENDING go back to waiting. */
export async function releaseStuck(now: Date): Promise<number> {
  const res = await NotetakerDeliveryModel.updateMany({ status: 'SENDING', updated_at: { $lt: new Date(now.getTime() - STUCK_MS) } }, { $set: { status: 'PENDING' } });
  return res.modifiedCount;
}

/** Send one claimed message, or say why it is not sent; throws when the channel failed (the caller retries). */
async function sendOne(delivery: LeanNotetakerDelivery): Promise<Outcome> {
  const meeting = await NotetakerMeetingModel.findById(delivery.meeting_id).lean<LeanNotetakerMeeting>();
  if (!meeting?.notes) return { status: 'CANCELLED', reason: 'The meeting or its notes are gone.' };
  const { row } = await notetakerSettingsService.source(delivery.source);
  const rule = row.deliveries.find((candidate) => candidate.id === delivery.rule_id);
  if (!rule?.enabled) return { status: 'CANCELLED', reason: 'The rule was switched off or removed before this was due.' };
  const doc = buildMom(meeting, meeting.notes, delivery.content, row.mom_sections, await meetingLink(meeting.source, meeting._id));
  if (!doc) return { status: 'SKIPPED', reason: 'Nothing to send: the meeting has nothing in this part.' };
  if (delivery.channel === 'EMAIL') await sendByEmail(delivery.target, doc);
  else if (delivery.channel === 'SLACK') await sendBySlack(delivery.target, doc);
  else await sendByWhatsapp(delivery.target, rule.whatsapp_campaign, doc, meeting);
  return { status: 'SENT' };
}

async function note(delivery: LeanNotetakerDelivery, action: string, text: string): Promise<void> {
  await NotetakerMeetingModel.updateOne({ _id: delivery.meeting_id }, { $push: { events: event(action, 'system', `${delivery.channel} ${delivery.target}${text ? `: ${text}` : ''}`) } });
}

async function settle(delivery: LeanNotetakerDelivery, now: Date): Promise<boolean> {
  try {
    const outcome = await sendOne(delivery);
    if (outcome.status === 'SENT') {
      await NotetakerDeliveryModel.updateOne({ _id: delivery._id }, { $set: { status: 'SENT', sent_at: now, error: '' } });
      await note(delivery, 'DELIVERED', '');
      return true;
    }
    await NotetakerDeliveryModel.updateOne({ _id: delivery._id }, { $set: { status: outcome.status, error: outcome.reason } });
    return false;
  } catch (error) {
    const reason = (error instanceof Error ? error.message : String(error)).slice(0, 500);
    const last = delivery.attempts >= MAX_ATTEMPTS;
    await NotetakerDeliveryModel.updateOne(
      { _id: delivery._id },
      { $set: last ? { status: 'FAILED', error: reason } : { status: 'PENDING', error: reason, run_at: new Date(now.getTime() + delivery.attempts * RETRY_PAUSE_MS) } }
    );
    if (last) await note(delivery, 'DELIVERY_FAILED', reason);
    logs.server.warn('notetaker', 'delivery', { error, delivery_id: String(delivery._id), attempts: delivery.attempts });
    return false;
  }
}

/** Send what is due. Returns how many went out. One message's trouble never stops the others. */
export async function deliverDue(now = new Date()): Promise<number> {
  await releaseStuck(now);
  let sent = 0;
  for (let i = 0; i < BATCH; i += 1) {
    const claimed = await NotetakerDeliveryModel.findOneAndUpdate(
      { status: 'PENDING', run_at: { $lte: now } },
      { $set: { status: 'SENDING' }, $inc: { attempts: 1 } },
      { sort: { run_at: 1 }, new: true }
    ).lean<LeanNotetakerDelivery>();
    if (!claimed) break;
    if (await settle(claimed, now)) sent += 1;
  }
  return sent;
}
