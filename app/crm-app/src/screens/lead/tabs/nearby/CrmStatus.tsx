import { Text, XStack } from 'tamagui';
import { nearbyCrmStatus, nearbyOwnerText } from '@duncit/utils';

import type { NearbyMatch } from '@/features/nearby/nearbyTypes';
import { useTranslation } from '@/hooks/useTranslation';
import { StageBadge } from '@/screens/leads-funnel/StageBadge';

/** The lead's stage as it is in the CRM now, and who is on it. */
export function CrmStatus({ match }: Readonly<{ match: NearbyMatch }>) {
  const { t } = useTranslation();
  const owner = nearbyOwnerText(t, match);
  return (
    <XStack gap="$2" flexWrap="wrap" alignItems="center">
      <StageBadge {...nearbyCrmStatus(t, match)} />
      {owner ? <Text fontSize="$2">{owner}</Text> : null}
    </XStack>
  );
}
