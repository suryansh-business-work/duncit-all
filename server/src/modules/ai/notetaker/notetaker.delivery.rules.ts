/**
 * The standing send instructions of a console (Tech › Notetaker › a console's deliveries): who gets which
 * part of a meeting's notes, on which channel, and when. The same checks run when a person saves them
 * and when an MCP client does, so a rule that is saved can always be carried out.
 */
import { z } from 'zod';
import { isWhatsappDestination } from '@utils/phone';
import { DELIVERY_CHANNELS, DELIVERY_CONTENTS, DELIVERY_SCHEDULES, DELIVERY_TRIGGERS, type DeliveryChannel } from './notetaker.constants';

export const MAX_RULES = 20;
export const MAX_TARGETS = 20;
export const MAX_DELAY_MINUTES = 7 * 24 * 60;
export const DEFAULT_AT_TIME = '18:00';

const AT_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SLACK_CHANNEL = /^#?[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const EMAIL = z.string().email();

/** A WhatsApp number as the gateway wants it: country code first, digits only. */
export const whatsappNumber = (raw: string): string => raw.replace(/[^\d]/g, '');

/** Why one recipient is not usable on this channel, or '' when it is. */
export function targetProblem(channel: DeliveryChannel, target: string): string {
  if (channel === 'EMAIL') return EMAIL.safeParse(target).success ? '' : `${target} is not an email address.`;
  if (channel === 'SLACK') return SLACK_CHANNEL.test(target) ? '' : `${target} is not a Slack channel (use its id, or #name).`;
  return isWhatsappDestination(whatsappNumber(target)) ? '' : `${target} is not a WhatsApp number (country code first, for example 919876543210).`;
}

const text = (max: number) => z.string().trim().max(max);

export const deliveryRuleInput = z
  .object({
    id: z.string().trim().regex(/^[a-z0-9_-]{1,40}$/, 'A rule id is lower-case letters, digits, - or _.'),
    label: text(80),
    enabled: z.boolean(),
    channel: z.enum(DELIVERY_CHANNELS),
    content: z.enum(DELIVERY_CONTENTS),
    targets: z.array(text(120)).max(MAX_TARGETS, `At most ${MAX_TARGETS} recipients in a rule.`),
    include_owner: z.boolean(),
    trigger: z.enum(DELIVERY_TRIGGERS),
    schedule: z.enum(DELIVERY_SCHEDULES),
    delay_minutes: z.number().int().min(1).max(MAX_DELAY_MINUTES),
    at_time: z.string().trim().regex(AT_TIME, 'Give the time as HH:mm, for example 18:00.'),
    whatsapp_campaign: text(120),
  })
  .superRefine((rule, ctx) => {
    const seen = new Set<string>();
    rule.targets.forEach((target, index) => {
      const problem = target ? targetProblem(rule.channel, target) : 'A recipient is blank.';
      const key = rule.channel === 'WHATSAPP' ? whatsappNumber(target) : target.toLowerCase();
      if (!problem && seen.has(key)) ctx.addIssue({ code: 'custom', path: ['targets', index], message: `${target} is listed twice.` });
      else if (problem) ctx.addIssue({ code: 'custom', path: ['targets', index], message: problem });
      seen.add(key);
    });
    if (!rule.enabled) return;
    const reachable = rule.targets.length > 0 || (rule.channel === 'EMAIL' && rule.include_owner);
    if (!reachable) ctx.addIssue({ code: 'custom', path: ['targets'], message: 'Add at least one recipient, or turn the rule off.' });
    if (rule.channel === 'WHATSAPP' && !rule.whatsapp_campaign) {
      ctx.addIssue({ code: 'custom', path: ['whatsapp_campaign'], message: 'Pick the approved WhatsApp template (campaign) to send with.' });
    }
  });

export const deliveryRulesInput = z
  .array(deliveryRuleInput)
  .max(MAX_RULES, `At most ${MAX_RULES} rules in a console.`)
  .refine((rules) => new Set(rules.map((rule) => rule.id)).size === rules.length, 'Each rule needs an id of its own.');
