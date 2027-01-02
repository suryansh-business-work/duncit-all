import { Text, XStack, YStack } from 'tamagui';
import type { OrderingQuick, OrderingReason } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { OrderingIconDisc, type OrderingIcon } from '@/components/pod-ordering/OrderingIconDisc';
import { useTranslation } from '@/hooks/useTranslation';

const ICONS: Record<OrderingReason['key'], OrderingIcon> = {
  city: 'place',
  soonest: 'schedule',
  latest: 'history',
  ads: 'campaign',
  week: 'event',
  followers: 'groups',
  tie: 'swap-vert',
  match: 'tune',
  name: 'sort-by-alpha',
};

interface Props {
  quick: OrderingQuick;
  open: boolean;
  onClose: () => void;
  /** Opens the screen with every list's rules. */
  onSeeAll: () => void;
}

/** The short answer: up to three reasons, then the way to the full screen. */
export function PodOrderingSheet({ quick, open, onClose, onSeeAll }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="pod-ordering-sheet"
      title={quick.title}
      closeLabel={t('mweb.common.close')}
      variant="sheet"
      footer={
        <DuncitButton
          testID="pod-ordering-see-all"
          label={t('mweb.podOrdering.quick.seeAll')}
          variant="outline"
          size="lg"
          fullWidth
          onPress={onSeeAll}
        />
      }
    >
      <YStack gap={20}>
        {quick.reasons.map((reason) => (
          <XStack key={reason.key} alignItems="center" gap={16}>
            <OrderingIconDisc name={ICONS[reason.key]} />
            <YStack flex={1}>
              <Text fontSize={15} lineHeight={20} fontWeight="600" color="$color">
                {reason.title}
              </Text>
              <Text fontSize={14} lineHeight={19} color="$muted">
                {reason.text}
              </Text>
            </YStack>
          </XStack>
        ))}
      </YStack>
    </DuncitDialog>
  );
}
