/**
 * Turning a console's standing rules into the messages of one meeting. Planning writes one row per
 * recipient with the moment it is due; the sender (notetaker.delivery.send) does the rest. Planning twice is
 * harmless: a rule sends to a recipient once per meeting, so notes made again or a second review add nothing.
 */
import type { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { UserModel } from '@modules/access/user/user.model';
import { trimTrailingSlash } from '@modules/platform/mailAutomation/gmail.oauth';
import { logs } from '@observability/log';
import { startOfAppDay } from '@utils/app-time';
import { CONSOLE_URL_KEY, type DeliveryTrigger, type NotetakerSource } from './notetaker.constants';
import { buildMom } from './notetaker.mom';
import type { LeanNotetakerMeeting } from './notetaker.model';
import { NotetakerDeliveryModel } from './notetakerDelivery.model';
import type { NotetakerDeliveryRule } from './notetakerSettings.model';
import { notetakerSettingsService } from './notetakerSettings.service';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** When a rule's message is due: now, a delay after the trigger, or the next time the clock shows `at_time` (app time zone). */
export function dueAt(rule: Pick<NotetakerDeliveryRule, 'schedule' | 'delay_minutes' | 'at_time'>, now: Date): Date {
  if (rule.schedule === 'NOW') return now;
  if (rule.schedule === 'DELAY') return new Date(now.getTime() + rule.delay_minutes * MINUTE_MS);
  const [hours, minutes] = rule.at_time.split(':').map(Number);
  const today = new Date(startOfAppDay(now).getTime() + (hours * 60 + minutes) * MINUTE_MS);
  return today.getTime() > now.getTime() ? today : new Date(today.getTime() + DAY_MS);
}

/** The meeting's page in its console, or '' when that console's address is not set. */
export async function meetingLink(source: NotetakerSource, id: Types.ObjectId | string): Promise<string> {
  const base = (await getUrlConfigs())[CONSOLE_URL_KEY[source]];
  return base ? `${trimTrailingSlash(base)}/notetaker/${String(id)}` : '';
}

async function ownerEmail(meeting: LeanNotetakerMeeting): Promise<string> {
  const user = await UserModel.findById(meeting.owner_id).select('email').lean<{ email?: string }>();
  return user?.email?.trim().toLowerCase() ?? '';
}

/** The distinct recipients of a rule for one meeting (its owner too, when an email rule asks for them). */
async function recipients(rule: NotetakerDeliveryRule, meeting: LeanNotetakerMeeting): Promise<string[]> {
  const owner = rule.channel === 'EMAIL' && rule.include_owner ? await ownerEmail(meeting) : '';
  const all = [...rule.targets, owner].filter(Boolean);
  const seen = new Set<string>();
  return all.filter((target) => {
    const key = target.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Plan, but never let a planning failure undo what the person just did (the notes, the review): it is logged and the meeting stays as it is. */
export async function planSafely(meeting: LeanNotetakerMeeting, trigger: DeliveryTrigger): Promise<void> {
  try {
    await planDeliveries(meeting, trigger);
  } catch (error) {
    logs.server.error('notetaker', 'plan-deliveries', { error, meeting_id: String(meeting._id), trigger });
  }
}

/**
 * Plan the rules that wait for this moment (`AFTER_NOTES`: the notes were just made; `AFTER_REVIEW`: the owner
 * reviewed them). A part with nothing in it (no decisions were made) is recorded as skipped, not sent empty.
 * Returns how many new rows were planned.
 */
export async function planDeliveries(meeting: LeanNotetakerMeeting, trigger: DeliveryTrigger, now = new Date()): Promise<number> {
  if (!meeting.notes) return 0;
  const { row } = await notetakerSettingsService.source(meeting.source);
  const rules = row.deliveries.filter((rule) => rule.enabled && rule.trigger === trigger);
  const link = await meetingLink(meeting.source, meeting._id);
  let planned = 0;
  for (const rule of rules) {
    const empty = buildMom(meeting, meeting.notes, rule.content, row.mom_sections, link) === null;
    for (const target of await recipients(rule, meeting)) {
      const res = await NotetakerDeliveryModel.updateOne(
        { meeting_id: meeting._id, rule_id: rule.id, target },
        {
          $setOnInsert: {
            source: meeting.source,
            rule_label: rule.label,
            channel: rule.channel,
            content: rule.content,
            run_at: dueAt(rule, now),
            status: empty ? 'SKIPPED' : 'PENDING',
            error: empty ? 'Nothing to send: the meeting has nothing in this part.' : '',
          },
        },
        { upsert: true }
      );
      planned += res.upsertedCount;
    }
  }
  if (planned) logs.server.info('notetaker', 'deliveries-planned', { meeting_id: String(meeting._id), trigger, planned });
  return planned;
}
