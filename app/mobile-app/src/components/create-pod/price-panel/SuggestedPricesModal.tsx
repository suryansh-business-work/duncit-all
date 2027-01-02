import { Modal, ScrollView } from 'react-native';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { SHEET_SAFE_AREA } from '@/components/DuncitDialog/sheet-body';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';

import { ModalThemeScope } from '@/components/ModalThemeScope';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useSuggestedTicketPrices } from '@/hooks/useSuggestedTicketPrices';
import { SuggestedPricesTable } from './SuggestedPricesTable';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  open: boolean;
  onClose: () => void;
  noOfSpots: number;
  venueId: string | null;
  venueAmount: number | null;
  /** Priced at the host's own-venue commission. */
  ownVenue?: boolean;
  symbol: string;
}

/**
 * "Suggested Ticket Prices" — the ₹x99 ladder with the host's projected payout
 * at each rung. Closes on the ✕, on a backdrop tap and on Esc / hardware back
 * (`onRequestClose`). The ladder is fetched only while the modal is open.
 * mWeb twin.
 */
export function SuggestedPricesModal({
  open,
  onClose,
  noOfSpots,
  venueId,
  venueAmount,
  ownVenue,
  symbol,
}: Readonly<Props>) {
  const { color } = useThemeColors();
  const { t } = useTranslation();
  const close = t('mweb.auth.close');
  const { prices, isLoading, error } = useSuggestedTicketPrices(
    open,
    noOfSpots,
    venueId,
    venueAmount,
    ownVenue,
  );

  let body = <SuggestedPricesTable prices={prices} symbol={symbol} />;
  if (isLoading) {
    body = (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        testID="suggested-prices-loading"
        size="small"
        color="$primary"
      />
    );
  } else if (error) {
    body = (
      <Text role="alert" testID="suggested-prices-error" fontSize={13} color="$danger">
        {t('mweb.createPod.suggestedPricesError')}
      </Text>
    );
  } else if (prices.length === 0) {
    body = (
      <Text testID="suggested-prices-empty" fontSize={13} color="$muted">
        {t('mweb.createPod.suggestedPricesEmpty')}
      </Text>
    );
  }

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <ModalThemeScope>
        <YStack
          flex={1}
          alignItems="center"
          justifyContent="center"
          testID="suggested-prices-modal"
          onAccessibilityEscape={onClose}
        >
          <YStack
            pressStyle={PRESS_STYLE.surface}
            testID="suggested-prices-backdrop"
            importantForAccessibility="no"
            role="button"
            aria-label={close}
            onPress={onClose}
            position="absolute"
            top={0}
            left={0}
            right={0}
            bottom={0}
            backgroundColor="rgba(0,0,0,0.5)"
          />
          <YStack
            width="90%"
            maxWidth={460}
            maxHeight="85%"
            backgroundColor="$surface"
            borderRadius={28}
            padding={20}
            gap={12}
          >
            <ModalSafeArea edges={[]} style={SHEET_SAFE_AREA}>
              <XStack alignItems="center" justifyContent="space-between" gap={12}>
                <Text
                  testID="suggested-prices-title"
                  role="heading"
                  fontSize={17}
                  fontWeight="600"
                  color="$color"
                  flexShrink={1}
                >
                  {t('mweb.createPod.suggestedPricesTitle')}
                </Text>
                <XStack
                  testID="suggested-prices-close"
                  tabIndex={0}
                  role="button"
                  aria-label={close}
                  onPress={onClose}
                  width={40}
                  height={40}
                  borderRadius={20}
                  alignItems="center"
                  justifyContent="center"
                  backgroundColor="$soft"
                  pressStyle={PRESS_STYLE.control}
                >
                  <MaterialIcons name="close" size={20} color={color} />
                </XStack>
              </XStack>
              <ScrollView showsVerticalScrollIndicator={false}>
                <YStack gap={12} paddingVertical={12}>
                  {body}
                  <YStack
                    testID="suggested-prices-note"
                    backgroundColor="$primarySoft"
                    borderRadius={16}
                    padding={14}
                  >
                    <Text fontSize={13} fontWeight="600" color="$color">
                      {t('mweb.createPod.suggestedPricesNote')}
                    </Text>
                  </YStack>
                </YStack>
              </ScrollView>
            </ModalSafeArea>
          </YStack>
        </YStack>
      </ModalThemeScope>
    </Modal>
  );
}
