import type { PublishedDetail } from '@duncit/i18n';
import { Text, XStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';

interface Props {
  testID: string;
  title: string;
  /** Said while Legal has published nothing, so the card never looks broken. */
  empty: string;
  details: PublishedDetail[];
}

/** One published record (the Grievance Officer, or the company) — the RN twin of mWeb's card. */
export function PublishedDetailsCard({ testID, title, empty, details }: Readonly<Props>) {
  const filled = details.filter((detail) => detail.value);

  return (
    <SurfaceCard testID={testID} gap={8}>
      <Text fontSize={16} fontWeight="600" color="$color">
        {title}
      </Text>
      {filled.length === 0 ? (
        <Text fontSize={13} color="$muted">
          {empty}
        </Text>
      ) : (
        filled.map(({ field, label, value }) => (
          <XStack key={field} gap={12} justifyContent="space-between">
            <Text fontSize={13} color="$muted">
              {label}
            </Text>
            <Text fontSize={13} color="$color" flexShrink={1} textAlign="right">
              {value}
            </Text>
          </XStack>
        ))
      )}
    </SurfaceCard>
  );
}
