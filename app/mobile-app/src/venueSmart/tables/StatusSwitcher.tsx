import { Spinner, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { venueTableStatusKey } from '@duncit/utils';

import type { VenueTableStatus } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { STATUS_TONE, TABLE_STATUS_ORDER } from './tableModel';

interface Props {
  value: VenueTableStatus;
  /** The status being saved, if any; every choice waits meanwhile. */
  busy: string | null;
  onChange: (status: VenueTableStatus) => void;
}

/** Four big choices — free, occupied, needs cleaning, reserved — one tap each. */
export function StatusSwitcher({ value, busy, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={10}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmartFloor.detail.statusHeading')}
      </Text>
      <XStack
        role="radiogroup"
        aria-label={t('venueSmartFloor.detail.statusHeading')}
        flexWrap="wrap"
        gap={10}
      >
        {TABLE_STATUS_ORDER.map((status) => {
          const selected = status === value;
          const tone = STATUS_TONE[status];
          return (
            <XStack
              key={status}
              testID={`table-status-${status}`}
              role="radio"
              aria-checked={selected}
              aria-label={t(venueTableStatusKey(status))}
              aria-disabled={busy !== null}
              tabIndex={0}
              onPress={() => {
                if (!selected && busy === null) onChange(status);
              }}
              pressStyle={PRESS_STYLE.control}
              width="47%"
              flexGrow={1}
              minHeight={56}
              gap={8}
              alignItems="center"
              justifyContent="center"
              borderRadius={16}
              borderWidth={2}
              borderColor={selected ? tone : '$cardBorder'}
              backgroundColor={selected ? '$soft' : '$surface'}
            >
              {busy === status ? (
                <Spinner size="small" color="$primary" />
              ) : (
                <YStack width={12} height={12} borderRadius={999} backgroundColor={tone} />
              )}
              <Text fontSize={15} fontWeight={selected ? '700' : '500'} color="$color">
                {t(venueTableStatusKey(status))}
              </Text>
            </XStack>
          );
        })}
      </XStack>
    </YStack>
  );
}
