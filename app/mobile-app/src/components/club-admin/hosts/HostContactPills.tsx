import { XStack } from 'tamagui';

import { ActionLink } from '@/components/pod-pending/ActionLink';
import { useTranslation } from '@/hooks/useTranslation';
import { hostContactLinks, type HostContact, type HostContactLink } from './hostContact';

interface Props {
  contact: HostContact;
  /** Each pill is `<testID>-<channel>`. */
  testID: string;
  /**
   * `details` (default) spells out each channel ("Phone: 98…"), like the
   * console's contact chips; `reach` is the Call / WhatsApp / Email buttons on
   * the inactive-host warning.
   */
  variant?: 'details' | 'reach';
}

const DETAIL_KEY: Record<HostContactLink['key'], string> = {
  email: 'podDetailsPanel.podClubAdminsCard.email',
  phone: 'podDetailsPanel.podClubAdminsCard.phone',
  whatsapp: 'podDetailsPanel.podClubAdminsCard.whatsapp',
};

const REACH_KEY: Record<HostContactLink['key'], string> = {
  email: 'clubAdmin.hosts.email',
  phone: 'clubAdmin.hosts.call',
  whatsapp: 'clubAdmin.hosts.whatsapp',
};

/** Every way to reach a host, as tappable pills. Renders nothing when there is none. */
export function HostContactPills({ contact, testID, variant = 'details' }: Readonly<Props>) {
  const { t } = useTranslation();
  const links = hostContactLinks(contact);
  if (links.length === 0) return null;
  return (
    <XStack gap={8} flexWrap="wrap">
      {links.map((link) => (
        <ActionLink
          key={link.key}
          testID={`${testID}-${link.key}`}
          icon={link.icon}
          label={
            variant === 'reach'
              ? t(REACH_KEY[link.key])
              : `${t(DETAIL_KEY[link.key])}: ${link.value}`
          }
          url={link.url}
        />
      ))}
    </XStack>
  );
}
