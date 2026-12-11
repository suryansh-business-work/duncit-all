import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import type { OfferPayout } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { offerMoney } from './offer-format';

/** One end of a payout as the server returns it (`VenueOfferPayoutPoint`). */
type PayoutPoint = OfferPayout['min'];

interface Props {
  /** The reader's own payout; null/undefined while there is none to show. */
  payout?: { min: PayoutPoint; max: PayoutPoint } | null;
  /** A payout is being worked out (and none is shown yet). */
  loading?: boolean;
  testID?: string;
}

interface CardProps {
  label: string;
  amount: number;
  caption: string;
  /** The sure payout is tinted: green when it pays, red when it is a loss. The max payout sits on a plain card. */
  sure: boolean;
  testID: string;
}

/** One payout card: its name, the amount big, and when it is paid. */
function PayoutCard({ label, amount, caption, sure, testID }: Readonly<CardProps>) {
  const paid = amount > 0;
  const ink = paid ? '$success' : '$danger';
  const tint = paid ? '$successSoft' : '$dangerSoft';
  return (
    <YStack
      flex={1}
      gap={2}
      padding={10}
      borderRadius={12}
      backgroundColor={sure ? tint : '$surface'}
      testID={testID}
    >
      <Text fontSize={12} fontWeight="700" color={sure ? ink : '$muted'}>
        {label}
      </Text>
      <Text fontSize={22} fontWeight="800" color={sure ? ink : '$color'}>
        {offerMoney(amount)}
      </Text>
      <Text fontSize={12} color="$muted">
        {caption}
      </Text>
    </YStack>
  );
}

/**
 * "Your payout — Only you can see this": the Sure payout, what the reader
 * takes home when the pod just goes ahead, and the Max payout when every seat
 * sells, as two cards — one card when both are the same money. The server
 * only ever returns the reader's own side. A loss reads in the danger colour.
 * mWeb twin: OfferPayoutView.
 */
export function OfferPayoutView({
  payout,
  loading = false,
  testID = 'offer-payout',
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();

  if (!payout) {
    return loading ? (
      <XStack gap={8} alignItems="center" testID={`${testID}-loading`}>
        <Spinner color="$primary" />
        <Text fontSize={13} color="$muted">
          {t('availability.agreement.payoutLoading')}
        </Text>
      </XStack>
    ) : null;
  }
  const range = t('availability.agreement.payoutRange', {
    vars: { min: offerMoney(payout.min.amount), max: offerMoney(payout.max.amount) },
  });

  return (
    <YStack
      testID={testID}
      gap={8}
      padding={12}
      borderRadius={12}
      borderWidth={1}
      borderColor="$borderColor"
      backgroundColor="$soft"
    >
      <XStack gap={6} alignItems="center">
        <MaterialIcons name="lock-outline" size={16} color={muted} aria-hidden />
        <Text role="heading" fontSize={15} fontWeight="800" color="$color">
          {t('availability.agreement.payoutTitle')}
        </Text>
      </XStack>
      <Text fontSize={12} color="$muted">
        {t('availability.agreement.payoutPrivate')}
      </Text>
      <XStack gap={8} aria-label={range} testID={`${testID}-range`}>
        <PayoutCard
          sure
          testID={`${testID}-min`}
          label={t('availability.agreement.payoutMin')}
          amount={payout.min.amount}
          caption={t('availability.agreement.payoutMinAt', {
            vars: { count: payout.min.paid_guests },
          })}
        />
        {payout.min.amount === payout.max.amount ? null : (
          <PayoutCard
            sure={false}
            testID={`${testID}-max`}
            label={t('availability.agreement.payoutMax')}
            amount={payout.max.amount}
            caption={t('availability.agreement.payoutMaxAt', {
              vars: { count: payout.max.paid_guests },
            })}
          />
        )}
      </XStack>
    </YStack>
  );
}
