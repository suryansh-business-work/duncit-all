import { useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from '@duncit/app-settings';
import CampaignWizard from '../../../wizard/CampaignWizard';
import type { CampaignFormProps } from '../../../wizard/CampaignWizardPage';
import { popupRows } from '../../app-copy';
import { useAppReview } from '../../wizard/useAppReview';
import { useShownForm } from '../../wizard/useShownForm';
import PopupContentStep from '../PopupContentStep';
import PopupPreview from '../PopupPreview';
import { popupCampaignSchema, SAYS, toDraftInput, type PopupCampaignValues } from './popup-campaign.types';

/** A popup campaign: who sees it and on what, what it is called, what it shows, and from when until when. */
export default function PopupCampaignForm({ title, initialValues, campaignId }: Readonly<CampaignFormProps<PopupCampaignValues>>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(popupCampaignSchema(t)), [t]);
  const { control, values, gate, wizard, audience, detailsStep, content, review } = useShownForm<PopupCampaignValues>({
    channel: 'POPUP',
    initialValues,
    resolver,
    campaignId,
    toInput: toDraftInput,
    says: SAYS,
  });
  const { rows, estimates } = useAppReview({ values, gate, says: popupRows(t, values) });

  return (
    <CampaignWizard
      {...wizard}
      title={title}
      subtitle={t('marketing.campaigns.summary.popup')}
      steps={[audience, detailsStep(), content(<PopupContentStep control={control} values={values} />), review({ rows, estimates, preview: <PopupPreview content={values} /> })]}
    />
  );
}
