import type { SettingsSection } from '../apps';
import type { MobileApp } from '../queries';
import AuditLogs from './AuditLogs';
import ConfigSettings from './ConfigSettings';
import CredentialsSettings from './CredentialsSettings';
import DistributionSettings from './distribution';
import GeneralSettings from './GeneralSettings';
import NotificationSettings from './NotificationSettings';
import SigningSettings from './SigningSettings';

/** One settings page of one application. */
export default function SettingsSectionView({ app, section }: Readonly<{ app: MobileApp; section: SettingsSection }>) {
  switch (section) {
    case 'environment':
      return <ConfigSettings app={app} />;
    case 'credentials':
      return <CredentialsSettings app={app} />;
    case 'signing':
      return <SigningSettings app={app} />;
    case 'distribution':
      return <DistributionSettings app={app} />;
    case 'notifications':
      return <NotificationSettings app={app} />;
    case 'audit':
      return <AuditLogs app={app} />;
    default:
      return <GeneralSettings app={app} />;
  }
}
