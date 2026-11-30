import { useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from '@duncit/app-settings';
import type { ReadyMade } from '../../wizard/audience/audience';
import CampaignWizard from '../../wizard/CampaignWizard';
import type { CampaignFormProps } from '../../wizard/CampaignWizardPage';
import { useCampaignForm } from '../../wizard/useCampaignForm';
import EmailContentStep from '../content/EmailContentStep';
import { SAVE_EMAIL_CAMPAIGN } from '../queries';
import { BODY_FIELD, emailCampaignSchema, toDraftInput, type EmailCampaignValues } from './email-campaign.types';
import { useEmailReview } from './useEmailReview';

const READY_MADE: readonly ReadyMade[] = ['ALL_USERS', 'SUBSCRIBERS'];
const SAVE = { mutation: SAVE_EMAIL_CAMPAIGN, field: 'saveEmailCampaign' };
/** Half an email can be kept from its content; what is written of these must still be right. */
const DRAFT = { step: 'content', fields: () => ['preheader', 'reply_to'] as const };
/** The server knows one body; the form keeps one for each way to write it. */
const places = ({ editor }: EmailCampaignValues) => ({ body: { field: BODY_FIELD[editor], step: DRAFT.step } });

/** An email campaign: who it goes to, what it is called, what it says, and when. */
export default function EmailCampaignForm({ title, initialValues, campaignId }: Readonly<CampaignFormProps<EmailCampaignValues>>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(emailCampaignSchema(t)), [t]);
  const { control, values, gate, complete, wizard, audienceStep, detailsStep, reviewStep } = useCampaignForm<EmailCampaignValues>({
    channel: 'EMAIL',
    initialValues,
    resolver,
    campaignId,
    save: SAVE,
    toInput: toDraftInput,
    draft: DRAFT,
    places,
  });
  const review = useEmailReview(values, gate);

  return (
    <CampaignWizard
      {...wizard}
      title={title}
      subtitle={t('marketing.campaigns.summary.email')}
      steps={[
        audienceStep({ readyMade: READY_MADE }),
        detailsStep(),
        {
          key: 'content',
          label: t('marketing.campaigns.step.content'),
          check: () => complete('subject', 'preheader', 'reply_to', BODY_FIELD[values.editor]),
          content: <EmailContentStep control={control} onVerify={(field) => complete(field)} />,
        },
        reviewStep(review),
      ]}
    />
  );
}
