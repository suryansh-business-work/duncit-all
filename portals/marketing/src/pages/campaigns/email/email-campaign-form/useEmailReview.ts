import { EM_DASH } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignSettings } from '../../settings/queries';
import type { AudienceGate } from '../../wizard/audience/useAudienceGate';
import type { ReviewRow } from '../../wizard/ReviewStep';
import { useReviewBasics } from '../../wizard/useReviewBasics';
import { editorLabel } from '../email-copy';
import type { EmailCampaignValues } from './email-campaign.types';

const perMinute = (settings: CampaignSettings): number => settings.email_per_minute;

/** Everything the last step says about an email campaign before it goes. */
export function useEmailReview(values: EmailCampaignValues, gate: AudienceGate): { rows: ReviewRow[]; estimates: ReviewRow[] } {
  const { t } = useTranslation();
  const { rows, estimates, settings } = useReviewBasics(values, gate, perMinute);

  return {
    rows: [
      ...rows,
      { label: t('marketing.campaigns.email.subject'), value: values.subject },
      { label: t('marketing.campaigns.email.preheader'), value: values.preheader || EM_DASH },
      { label: t('marketing.campaigns.email.replyTo'), value: values.reply_to || settings?.email_reply_to || EM_DASH },
      { label: t('marketing.campaigns.email.writtenAs'), value: editorLabel(t, values.editor) },
    ],
    estimates,
  };
}
