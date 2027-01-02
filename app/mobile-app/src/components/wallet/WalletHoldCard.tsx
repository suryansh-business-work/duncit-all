import { Text, XStack, YStack } from 'tamagui';
import type { WalletHoldView } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';

interface Props {
  /** `walletHoldView` of @duncit/utils. */
  view: WalletHoldView;
  title: string;
  testID: string;
}

/** What is not in the available balance and why, whether there is a verified
 * account to pay, and when a request is paid. Twin of mWeb's WalletHoldCard
 * (rule 27). */
export function WalletHoldCard({ view, title, testID }: Readonly<Props>) {
  return (
    <SurfaceCard testID={testID} gap={12} padding={16}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {title}
      </Text>
      {view.held.map((row) => (
        <YStack key={row.id} testID={`${testID}-${row.id}`}>
          <XStack justifyContent="space-between" gap={8}>
            <Text fontSize={14} color="$color" flexShrink={1}>
              {row.label}
            </Text>
            <Text fontSize={14} fontWeight="700" color="$color">
              {row.value}
            </Text>
          </XStack>
          <Text fontSize={12} color="$muted">
            {row.why}
          </Text>
        </YStack>
      ))}
      {view.account ? (
        <Text
          testID={`${testID}-account`}
          role={view.account.ok ? undefined : 'alert'}
          fontSize={13}
          fontWeight="600"
          color={view.account.ok ? '$success' : '$warning'}
        >
          {view.account.text}
        </Text>
      ) : null}
      {view.notes.map((note) => (
        <Text key={note} fontSize={12} color="$muted">
          {note}
        </Text>
      ))}
    </SurfaceCard>
  );
}
