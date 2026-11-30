import { useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from '@duncit/app-settings';
import CampaignWizard from '../../../wizard/CampaignWizard';
import type { CampaignFormProps } from '../../../wizard/CampaignWizardPage';
import { statusRows } from '../../app-copy';
import { useAppReview } from '../../wizard/useAppReview';
import { useShownForm } from '../../wizard/useShownForm';
import StatusContentStep from '../StatusContentStep';
import StatusPreview from '../StatusPreview';
import { SAYS, statusCampaignSchema, toDraftInput, type StatusCampaignValues } from './status-campaign.types';

/** A status campaign: who sees it and on what, what it is called, what it shows, and from when until when. */
export default function StatusCampaignForm({ title, initialValues, campaignId }: Readonly<CampaignFormProps<StatusCampaignValues>>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(statusCampaignSchema(t)), [t]);
  const form = useShownForm<StatusCampaignValues>({ channel: 'STATUS', initialValues, resolver, campaignId, toInput: toDraftInput, says: SAYS });
  const { control, values, setValue, gate } = form;
  const { rows, estimates } = useAppReview({ values, gate, says: statusRows(t, values) });

  return (
    <CampaignWizard
      {...form.wizard}
      title={title}
      subtitle={t('marketing.campaigns.summary.status')}
      steps={[
        form.audience,
        form.detailsStep(),
        form.content(<StatusContentStep control={control} values={values} setValue={setValue} />),
        form.review({ rows, estimates, preview: <StatusPreview content={values} /> }),
      ]}
    />
  );
}
