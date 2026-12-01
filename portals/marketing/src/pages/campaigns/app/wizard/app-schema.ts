import { z } from 'zod';
import { CAMPAIGN_DEVICES, type CampaignDevice } from '@duncit/utils';
import type { AppChannel } from '../../channels';
import type { T } from '../../labels';
import { audienceSchema, fromChoice, NO_AUDIENCE, toAudienceInput } from '../../wizard/audience/audience';
import type { CampaignSource } from '../../wizard/CampaignWizardPage';
import { asCopy, detailsShape, NOW, scheduleShape, type ScheduleValues } from '../../wizard/schema';
import type { CampaignFormValues } from '../../wizard/useCampaignForm';
import { isAppLink } from '../app-rules';
import type { AppCampaignInput, AppContent, ShownContent } from '../queries';

/** The parts of an app campaign all three kinds have, and the part a popup and a status have beside them: when they stop. */

export interface AppCampaignValues extends CampaignFormValues {
  devices: CampaignDevice[];
}

export const appShape = (t: T) => ({
  audience: audienceSchema(t),
  ...detailsShape(t),
  devices: z.array(z.enum(CAMPAIGN_DEVICES as [CampaignDevice, ...CampaignDevice[]])).min(1, t('marketing.campaigns.device.required')),
  ...scheduleShape(),
});

/** Text of a bounded length. */
export const textField = (t: T, max: number, min = 0) =>
  z
    .string()
    .trim()
    .min(min, t('marketing.campaigns.basics.nameShort', { vars: { min } }))
    .max(max, t('marketing.campaigns.basics.nameLong', { vars: { max } }));

/** Where a tap goes, when it goes anywhere. */
export const linkField = (t: T, max: number) => textField(t, max).refine((link) => !link || isAppLink(link), t('marketing.appPopups.useAFullHttpsLinkOr'));

export const blankApp = (devices: readonly CampaignDevice[]): AppCampaignValues => ({ ...NOW, name: '', description: '', audience: NO_AUDIENCE, devices: [...devices] });

/** What is kept of a stored campaign besides what it says, over a blank form. */
export function storedApp<V extends AppCampaignValues>(blank: V, { campaign, app }: CampaignSource & { app: AppContent | null }): V {
  const booked: Partial<ScheduleValues> = campaign.scheduled_at ? { when: 'LATER', at: campaign.scheduled_at } : {};
  const kept: Partial<AppCampaignValues> = app ? { audience: fromChoice(app.audience), devices: app.devices } : {};
  return { ...blank, name: campaign.name, description: campaign.description, ...kept, ...booked };
}

/** The form as the API takes it, kept as a draft, before what it says. Null while no audience is picked, which the API needs even of a draft. */
export function appInput(channel: AppChannel, values: AppCampaignValues, id: string | undefined): AppCampaignInput | null {
  const audience = toAudienceInput(values.audience);
  if (!audience) return null;
  return {
    ...(id ? { id } : {}),
    channel,
    name: values.name.trim(),
    description: values.description.trim(),
    audience,
    devices: values.devices,
    ignore_quiet: values.ignore_quiet,
    schedule: { when: 'DRAFT' },
  };
}

/** After the days Campaign Settings say, at a moment, or when somebody ends it. */
export const ENDS = ['DAYS', 'AT', 'OPEN'] as const;
export type End = (typeof ENDS)[number];

export interface EndValues {
  end: End;
  /** For AT: the moment, as an ISO string. Empty until one is picked. */
  ends_at: string;
}

/** What a popup and a status have: they are shown, and stop being shown. */
export interface ShownValues extends AppCampaignValues, EndValues {}

export const shownShape = (t: T) => ({ ...appShape(t), end: z.enum(ENDS), ends_at: z.string() });

export const NO_END: EndValues = { end: 'DAYS', ends_at: '' };

/** Why it cannot stop then: no moment is picked, or it would be over before it starts. */
export function endProblem(t: T, { end, ends_at, when, at }: EndValues & Pick<ScheduleValues, 'when' | 'at'>, now: number): string | null {
  if (end !== 'AT') return null;
  const stops = new Date(ends_at).getTime();
  if (Number.isNaN(stops)) return t('marketing.campaigns.schedule.pickTime');
  // A start that is missing or has passed is said of itself.
  const starts = when === 'LATER' ? Math.max(new Date(at).getTime() || now, now) : now;
  return stops > starts ? null : t('marketing.campaigns.app.endsTooSoon');
}

/** When a stored one stops. One that runs for the settings' days has no moment of its own until it starts. */
export function storedEnd(app: ShownContent | null): EndValues {
  if (app?.open_ended) return { end: 'OPEN', ends_at: '' };
  return app?.ends_at ? { end: 'AT', ends_at: app.ends_at } : NO_END;
}

/** A copy is named as one and booked for nothing; a moment the other stopped at is not its own. */
export const shownCopy = <V extends ShownValues>(t: T, values: V): V => ({ ...asCopy(t, values), ...NO_END, ...(values.end === 'OPEN' ? { end: 'OPEN' as const } : {}) });

export const endInput = ({ end, ends_at }: EndValues): Pick<AppCampaignInput, 'ends_at' | 'open_ended'> => ({
  // A draft can be kept before its moment is picked.
  ends_at: (end === 'AT' && ends_at) || null,
  open_ended: end === 'OPEN',
});
