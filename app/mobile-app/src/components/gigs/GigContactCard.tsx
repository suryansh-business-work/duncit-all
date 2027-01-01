import { Text, YStack } from 'tamagui';
import type { GigContact } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { GigContactActions } from './GigContactActions';
import { ContactSharingNotice } from './GigNote';

/** A shared contact with call, WhatsApp and mail, and the free-for-now notice. mWeb twin: GigContactCard. */
export function GigContactCard({ contact }: Readonly<{ contact: GigContact }>) {
  const { t } = useTranslation();

  return (
    <SurfaceCard gap={10} testID="gig-contact">
      <Text fontSize={13} fontWeight="700" color="$color">
        {t('gigJobs.contact.title')}
      </Text>
      <YStack gap={2}>
        <Text fontSize={14.5} color="$color">
          {contact.name}
        </Text>
        {contact.phone ? (
          <Text fontSize={13} color="$muted">
            {contact.phone}
          </Text>
        ) : null}
        {contact.email ? (
          <Text fontSize={13} color="$muted">
            {contact.email}
          </Text>
        ) : null}
      </YStack>
      <GigContactActions contact={contact} testID="gig-contact" />
      <ContactSharingNotice />
    </SurfaceCard>
  );
}
