import { z } from 'zod';
import { CLOCK_TIME, EMAIL, SLACK_CHANNEL, WHATSAPP_NUMBER } from '@duncit/regex';

import type { Translate } from './translate';

/**
 * Duncit Meeting Notetaker, per console: the language of the notes, the sections of the minutes of meeting,
 * and the send rules (who gets which part of a meeting's notes, on which channel, and when). The bounds are
 * the server's own (`notetaker.delivery.rules.ts`), kept here so the form refuses what the API would.
 */

/** same = the language the people spoke (clear English when they mixed Hindi and English). */
export const NOTETAKER_NOTES_LANGUAGES = ['same', 'en', 'hi', 'hinglish'] as const;
export type NotetakerNotesLanguage = (typeof NOTETAKER_NOTES_LANGUAGES)[number];

/** The parts the minutes of meeting can hold, in the order they are written. */
export const NOTETAKER_MOM_SECTIONS = [
  'summary',
  'action_items',
  'decisions',
  'blockers',
  'requirements',
  'objections',
  'commitments',
  'follow_ups',
  'completed_work',
  'outputs',
] as const;
export type NotetakerMomSection = (typeof NOTETAKER_MOM_SECTIONS)[number];

export const NOTETAKER_DELIVERY_CHANNELS = ['EMAIL', 'SLACK', 'WHATSAPP'] as const;
export type NotetakerDeliveryChannelKey = (typeof NOTETAKER_DELIVERY_CHANNELS)[number];
/** The full minutes, or one part on its own. */
export const NOTETAKER_DELIVERY_CONTENTS = ['MOM', 'SUMMARY', 'ACTION_ITEMS', 'DECISIONS', 'FOLLOW_UPS'] as const;
export const NOTETAKER_DELIVERY_TRIGGERS = ['AFTER_REVIEW', 'AFTER_NOTES'] as const;
export const NOTETAKER_DELIVERY_SCHEDULES = ['NOW', 'DELAY', 'AT_TIME'] as const;
export type NotetakerDeliveryStatusKey = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'SKIPPED' | 'CANCELLED';

export const NOTETAKER_DELIVERY_LIMITS = { rulesMax: 20, targetsMax: 20, labelMax: 80, targetMax: 120, campaignMax: 120, delayMax: 7 * 24 * 60, defaultAtTime: '18:00', defaultDelay: 30 } as const;

/** The recipients as a person types them: one per line, or separated by commas or semicolons. */
export const splitTargets = (text: string): string[] => text.split(/[\n,;]+/).map((part) => part.trim()).filter(Boolean);

/** A WhatsApp number as the gateway wants it: country code first, digits only. */
export const whatsappDigits = (value: string): string => value.replaceAll(/\D/g, '');

/** Why one recipient does not suit the channel (a translation key), or '' when it does. */
export function targetProblemKey(channel: NotetakerDeliveryChannelKey, target: string): string {
  if (channel === 'EMAIL') return EMAIL.test(target) ? '' : 'notetaker.validation.target.email';
  if (channel === 'SLACK') return SLACK_CHANNEL.test(target) ? '' : 'notetaker.validation.target.slack';
  return WHATSAPP_NUMBER.test(whatsappDigits(target)) ? '' : 'notetaker.validation.target.whatsapp';
}

/** A fresh rule id that none of the console's rules has: lower-case letters, digits and `-`. */
export function newDeliveryRuleId(taken: readonly string[]): string {
  let n = taken.length + 1;
  while (taken.includes(`rule-${n}`)) n += 1;
  return `rule-${n}`;
}

export function makeNotetakerDeliveryRuleSchema(t: Translate) {
  const { labelMax, targetsMax, delayMax } = NOTETAKER_DELIVERY_LIMITS;
  const delay = t('notetaker.validation.number', { vars: { min: 1, max: delayMax } });
  return z
    .object({
      id: z.string().trim().min(1),
      label: z.string().trim().max(labelMax, t('notetaker.validation.tooLong', { vars: { max: labelMax } })),
      enabled: z.boolean(),
      channel: z.enum(NOTETAKER_DELIVERY_CHANNELS),
      content: z.enum(NOTETAKER_DELIVERY_CONTENTS),
      targets: z.string().transform(splitTargets),
      include_owner: z.boolean(),
      trigger: z.enum(NOTETAKER_DELIVERY_TRIGGERS),
      schedule: z.enum(NOTETAKER_DELIVERY_SCHEDULES),
      delay_minutes: z.coerce.number({ error: delay }).int(delay).min(1, delay).max(delayMax, delay),
      at_time: z.string().trim().regex(CLOCK_TIME, t('notetaker.validation.atTime')),
      whatsapp_campaign: z.string().trim().max(NOTETAKER_DELIVERY_LIMITS.campaignMax, t('notetaker.validation.tooLong', { vars: { max: NOTETAKER_DELIVERY_LIMITS.campaignMax } })),
    })
    .superRefine((rule, ctx) => {
      const seen = new Set<string>();
      if (rule.targets.length > targetsMax) ctx.addIssue({ code: 'custom', path: ['targets'], message: t('notetaker.validation.targets.tooMany', { vars: { max: targetsMax } }) });
      for (const target of rule.targets) {
        const problem = targetProblemKey(rule.channel, target);
        const key = rule.channel === 'WHATSAPP' ? whatsappDigits(target) : target.toLowerCase();
        if (problem) ctx.addIssue({ code: 'custom', path: ['targets'], message: t(problem, { vars: { target } }) });
        else if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['targets'], message: t('notetaker.validation.targets.duplicate', { vars: { target } }) });
        seen.add(key);
      }
      if (!rule.enabled) return;
      if (rule.targets.length === 0 && !(rule.channel === 'EMAIL' && rule.include_owner)) {
        ctx.addIssue({ code: 'custom', path: ['targets'], message: t('notetaker.validation.targets.none') });
      }
      if (rule.channel === 'WHATSAPP' && !rule.whatsapp_campaign) {
        ctx.addIssue({ code: 'custom', path: ['whatsapp_campaign'], message: t('notetaker.validation.campaign') });
      }
    });
}

/** What a rule holds as the form edits it (recipients as one text box). */
export type NotetakerDeliveryRuleValues = z.input<ReturnType<typeof makeNotetakerDeliveryRuleSchema>>;

/** A rule as the API returns it (`NotetakerDeliveryRule`). */
export interface NotetakerStoredDeliveryRule {
  id: string;
  label: string;
  enabled: boolean;
  channel: NotetakerDeliveryChannelKey;
  content: (typeof NOTETAKER_DELIVERY_CONTENTS)[number];
  targets: readonly string[];
  include_owner: boolean;
  trigger: (typeof NOTETAKER_DELIVERY_TRIGGERS)[number];
  schedule: (typeof NOTETAKER_DELIVERY_SCHEDULES)[number];
  delay_minutes: number;
  at_time: string;
  whatsapp_campaign: string;
}

export const toDeliveryRuleValues = (rule: NotetakerStoredDeliveryRule): NotetakerDeliveryRuleValues => ({ ...rule, targets: rule.targets.join('\n') });

/** A new rule: off, to nobody, sending the full minutes by email once the owner reviewed them. */
export function blankDeliveryRule(taken: readonly string[]): NotetakerDeliveryRuleValues {
  return {
    id: newDeliveryRuleId(taken),
    label: '',
    enabled: false,
    channel: 'EMAIL',
    content: 'MOM',
    targets: '',
    include_owner: false,
    trigger: 'AFTER_REVIEW',
    schedule: 'NOW',
    delay_minutes: NOTETAKER_DELIVERY_LIMITS.defaultDelay,
    at_time: NOTETAKER_DELIVERY_LIMITS.defaultAtTime,
    whatsapp_campaign: '',
  };
}
