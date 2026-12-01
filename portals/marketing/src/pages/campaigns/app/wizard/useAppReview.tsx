import { useTranslation } from '@duncit/app-settings';
import type { CampaignSettings } from '../../settings/queries';
import type { AudienceGate } from '../../wizard/audience/useAudienceGate';
import type { ReviewRow } from '../../wizard/ReviewStep';
import { useReviewBasics } from '../../wizard/useReviewBasics';
import DeviceList from '../parts/DeviceList';
import type { AppCampaignValues } from './app-schema';

interface Args {
  values: AppCampaignValues;
  gate: AudienceGate;
  /** What it says, as its channel says it. */
  says: readonly ReviewRow[];
  /** How fast the channel sends; one that is shown is not sent. */
  perMinute?: (settings: CampaignSettings) => number;
}

/** Everything the last step says about an app campaign before it goes: the shared rows, where it is shown and what it says. */
export function useAppReview({ values, gate, says, perMinute }: Readonly<Args>) {
  const { t } = useTranslation();
  const { rows, estimates, reachable } = useReviewBasics(values, gate, perMinute);
  const shownOn = { label: t('marketing.campaigns.device.label'), value: <DeviceList devices={values.devices} /> };
  return { rows: [...rows, shownOn, ...says], estimates, reachable };
}
