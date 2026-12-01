import { useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignSettings } from '../../../settings/queries';
import CampaignWizard from '../../../wizard/CampaignWizard';
import type { CampaignFormProps } from '../../../wizard/CampaignWizardPage';
import { notificationRows } from '../../app-copy';
import { useAppForm } from '../../wizard/useAppForm';
import { useAppReview } from '../../wizard/useAppReview';
import { useCampaignNumbers } from '../../../rates';
import NotificationContentStep from '../NotificationContentStep';
import NotificationPreview from '../NotificationPreview';
import { notificationCampaignSchema, SAYS, toDraftInput, type NotificationCampaignValues } from './notification-campaign.types';

const perMinute = (settings: CampaignSettings): number => settings.app_per_minute;

/** A notification campaign: who it goes to and on what, what it is called, what it says, and when. */
export default function NotificationCampaignForm({ title, initialValues, campaignId }: Readonly<CampaignFormProps<NotificationCampaignValues>>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const resolver = useMemo(() => zodResolver(notificationCampaignSchema(t)), [t]);
  const form = useAppForm<NotificationCampaignValues>({ channel: 'NOTIFICATION', initialValues, resolver, campaignId, toInput: toDraftInput, says: SAYS });
  const { control, values, gate, complete, wizard } = form;
  const { rows, estimates, reachable } = useAppReview({ values, gate, says: notificationRows(t, values), perMinute });
  // Whoever has none of the devices registered finds it in their notifications.
  const pushed = values.silent ? 0 : reachable - (gate.check?.without_push ?? 0);

  return (
    <CampaignWizard
      {...wizard}
      title={title}
      subtitle={t('marketing.campaigns.summary.notification')}
      steps={[
        form.audience,
        form.detailsStep(),
        form.content(<NotificationContentStep control={control} values={values} onCheck={() => complete(...SAYS)} />),
        form.reviewStep({
          rows,
          estimates: [...estimates, { label: t('marketing.campaigns.notification.pushed'), value: numbers.count(pushed) }],
          // Nothing is heard of one with no push, at any hour.
          quiet: !values.silent,
          preview: <NotificationPreview content={values} devices={values.devices} />,
        }),
      ]}
    />
  );
}
