import { z } from 'zod';
import type { T } from '../labels';
import type { CampaignScheduleInput } from '../queries';

/** The parts of a campaign every channel's form has, with the limits the server holds them to. */

export const NAME_MIN = 3;
export const NAME_MAX = 120;
export const DESCRIPTION_MAX = 600;

export interface DetailsValues {
  name: string;
  description: string;
}

export const detailsShape = (t: T) => ({
  name: z
    .string()
    .trim()
    .min(NAME_MIN, t('marketing.campaigns.basics.nameShort', { vars: { min: NAME_MIN } }))
    .max(NAME_MAX, t('marketing.campaigns.basics.nameLong', { vars: { max: NAME_MAX } })),
  description: z
    .string()
    .trim()
    .max(DESCRIPTION_MAX, t('marketing.campaigns.basics.descriptionLong', { vars: { max: DESCRIPTION_MAX } })),
});

export const WHENS = ['NOW', 'LATER', 'DRAFT'] as const;
export type When = (typeof WHENS)[number];

export interface ScheduleValues {
  when: When;
  /** For LATER: the moment, as an ISO string. Empty until one is picked. */
  at: string;
  /** Send inside quiet hours too. */
  ignore_quiet: boolean;
}

export const NOW: ScheduleValues = { when: 'NOW', at: '', ignore_quiet: false };

/** A new campaign written like another: named as a copy, and not booked for anything. */
export const asCopy = <V extends DetailsValues & ScheduleValues>(t: T, values: V): V => ({
  ...values,
  ...NOW,
  ignore_quiet: values.ignore_quiet,
  name: t('marketing.campaigns.copyOf', { vars: { name: values.name } }).slice(0, NAME_MAX),
});

export const scheduleShape = () => ({
  when: z.enum(WHENS),
  at: z.string(),
  ignore_quiet: z.boolean(),
});

/** A time that is missing, unreadable or past is not one to send at. */
export function scheduleProblem(t: T, { when, at }: Pick<ScheduleValues, 'when' | 'at'>, now: number): string | null {
  if (when !== 'LATER') return null;
  const moment = new Date(at).getTime();
  if (Number.isNaN(moment)) return t('marketing.campaigns.schedule.pickTime');
  return moment > now ? null : t('marketing.campaigns.schedule.past');
}

export const toScheduleInput = ({ when, at }: Pick<ScheduleValues, 'when' | 'at'>): CampaignScheduleInput => (when === 'LATER' ? { when, at } : { when });
