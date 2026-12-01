import { useQuery } from '@apollo/client/react';
import { EM_DASH } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { audienceKindLabel, type T } from '../labels';
import { CAMPAIGN_AUDIENCE_LISTS, type CampaignAudienceList } from '../queries';
import { useCampaignNumbers } from '../rates';
import { CAMPAIGN_SETTINGS, type CampaignSettings } from '../settings/queries';
import type { AudienceValue } from './audience/audience';
import type { AudienceGate } from './audience/useAudienceGate';
import type { ReviewRow } from './ReviewStep';
import type { CampaignFormValues } from './useCampaignForm';

/** The audience by name: the list's, or what the ready-made one is called. */
function audienceName(t: T, { kind, list_id }: AudienceValue, lists: readonly CampaignAudienceList[]): string {
  if (kind === '') return EM_DASH;
  return kind === 'LIST' ? (lists.find((list) => list.id === list_id)?.name ?? EM_DASH) : audienceKindLabel(t, kind);
}

/**
 * What the last step says of every message before its channel adds what it
 * says and what it costs: what it is called, who it is for, and how many of them
 * get it. `perMinute` is how fast the channel sends, for how long that takes; a
 * channel that does not send one message at a time has none.
 */
export function useReviewBasics({ name, description, audience }: CampaignFormValues, gate: AudienceGate, perMinute?: (settings: CampaignSettings) => number) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const lists = useQuery<{ audienceLists: CampaignAudienceList[] }>(CAMPAIGN_AUDIENCE_LISTS).data?.audienceLists ?? [];
  const settings = useQuery<{ campaignSettings: CampaignSettings }>(CAMPAIGN_SETTINGS).data?.campaignSettings;
  const reachable = gate.check?.reachable ?? 0;
  const left = (gate.check?.total ?? 0) - reachable;
  const excluded = lists.filter((list) => audience.exclude_list_ids.includes(list.id)).map((list) => list.name);

  const timeToSend = (): string => {
    if (!settings || !perMinute) return EM_DASH;
    const minutes = Math.ceil(reachable / perMinute(settings));
    return t('marketing.campaigns.review.minutes', { count: minutes, vars: { n: numbers.count(minutes) } });
  };
  const rows: ReviewRow[] = [
    { label: t('marketing.common.campaignName'), value: name },
    { label: t('marketing.campaigns.basics.description'), value: description || EM_DASH },
    { label: t('marketing.common.audience'), value: audienceName(t, audience, lists) },
    { label: t('marketing.campaigns.audience.exclude'), value: excluded.join(', ') || EM_DASH },
  ];
  const estimates: ReviewRow[] = [
    { label: t('marketing.campaigns.review.getIt'), value: numbers.count(reachable) },
    { label: t('marketing.campaigns.review.leftOut'), value: numbers.count(left) },
  ];
  const forced = gate.check?.forced ?? 0;
  if (forced > 0) estimates.push({ label: t('marketing.campaigns.audiencePeople.byHand'), value: numbers.count(forced) });
  if (perMinute) estimates.push({ label: t('marketing.campaigns.review.timeToSend'), value: timeToSend() });

  return { rows, estimates, reachable, settings };
}
