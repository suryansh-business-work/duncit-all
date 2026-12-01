import { NOTIFICATION_CAMPAIGN } from '../queries';
import AppWizardPage from '../wizard/AppWizardPage';
import NotificationCampaignForm, { blankNotificationCampaign, copyOfNotificationCampaign, fromNotificationCampaign } from './notification-campaign-form';

/** The notification wizard. */
export default function NotificationWizardPage() {
  return (
    <AppWizardPage
      channel="NOTIFICATION"
      query={NOTIFICATION_CAMPAIGN}
      blank={blankNotificationCampaign}
      from={fromNotificationCampaign}
      copyOf={copyOfNotificationCampaign}
      Form={NotificationCampaignForm}
    />
  );
}
