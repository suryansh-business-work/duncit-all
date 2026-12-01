import { MailPreferencesCard } from './MailPreferencesCard';
import { OtpChannelsCard } from './OtpChannelsCard';
import { WhatsAppPreferencesCard } from './WhatsAppPreferencesCard';

/** What Duncit sends this account, per channel, and where its codes go. */
export function NotificationsTab() {
  return (
    <>
      <MailPreferencesCard />
      <WhatsAppPreferencesCard />
      <OtpChannelsCard />
    </>
  );
}
