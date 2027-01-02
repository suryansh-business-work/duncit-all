import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PAYMENT_FAILURE_KEYS, type PaymentFailure } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { DuncitButton } from '@/components/DuncitButton';
import { DialogHeader } from '@/components/DuncitDialog';
import { DeductedNotice } from './DeductedNotice';
import { PaymentIdLine } from './PaymentIdLine';
import { PaymentSupportSection } from './PaymentSupportSection';

const BODY_STYLE = { flexShrink: 1 } as const;
const BODY_CONTENT = { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 4, gap: 12 } as const;

/** The screen lets the buyer file a deduction claim against this Duncit payment. */
export interface PaymentClaimCapability {
  paymentDocId: string;
}

interface Props {
  failure: PaymentFailure | null;
  ticketNo: string | null;
  ticketPending: boolean;
  ticketFailed: boolean;
  /** Pod checkout only. Without it the Support section is not shown. */
  claim?: PaymentClaimCapability | null;
  onRetry: () => void;
  onClose: () => void;
}

/**
 * Why the payment did not go through, said properly.
 *
 * The twin of mWeb's dialog (rule 27): same three outcomes, same words, from
 * the shared bundle. Every outcome shows Razorpay's payment id when there is
 * one and what happens to deducted money; a timeout also gets the ticket opened
 * on the buyer's behalf. The Support section — "my payment was deducted" —
 * appears only where the screen passes a claim capability.
 */
export function PaymentFailureDialog({
  failure,
  ticketNo,
  ticketPending,
  ticketFailed,
  claim,
  onRetry,
  onClose,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { danger } = useThemeColors();
  const insets = useSafeAreaInsets();
  if (!failure) return null;

  const keys = PAYMENT_FAILURE_KEYS[failure.kind];

  return (
    <YStack
      testID="payment-failure-dialog"
      position="absolute"
      top={0}
      left={0}
      right={0}
      bottom={0}
      zIndex={300}
      backgroundColor="rgba(0,0,0,0.55)"
      justifyContent="flex-end"
    >
      {/* A bottom sheet, drawn in place rather than as a second Modal: it opens
          as the gateway's own window is closing. */}
      <YStack
        maxHeight="88%"
        borderTopLeftRadius={28}
        borderTopRightRadius={28}
        overflow="hidden"
        backgroundColor="$surface"
      >
        <DialogHeader
          testID="payment-failure-dialog"
          title={t(keys.title)}
          closeLabel={t('mweb.common.close')}
          onClose={onClose}
        />
        <ScrollView style={BODY_STYLE} contentContainerStyle={BODY_CONTENT}>
          <YStack
            width={40}
            height={40}
            borderRadius={20}
            alignItems="center"
            justifyContent="center"
            backgroundColor="$dangerSoft"
          >
            <MaterialIcons name="error-outline" size={24} color={danger} />
          </YStack>
          <Text fontSize={14} color="$color">
            {t(keys.body)}
          </Text>

          {/* The gateway's own words, never ours — a buyer ringing their bank
              needs the reason the bank will recognise. */}
          {failure.description ? (
            <Text fontSize={11} color="$muted">
              {t('mweb.payment.gatewaySaid', { vars: { reason: failure.description } })}
            </Text>
          ) : null}

          <DeductedNotice />

          {failure.paymentId ? <PaymentIdLine paymentId={failure.paymentId} /> : null}

          {failure.raisesTicket ? (
            <YStack gap={4} testID="payment-ticket-status">
              {ticketPending ? (
                <Text fontSize={11} color="$muted">
                  {t('mweb.payment.ticketPending')}
                </Text>
              ) : null}
              {ticketNo ? (
                <Text testID="payment-ticket-no" fontSize={13} color="$color">
                  {t('mweb.payment.ticketRaised', { vars: { ticket: ticketNo } })}
                </Text>
              ) : null}
              {ticketFailed ? (
                <Text fontSize={11} color="$muted">
                  {t('mweb.payment.ticketFailed')}
                </Text>
              ) : null}
            </YStack>
          ) : null}

          {claim?.paymentDocId ? <PaymentSupportSection paymentDocId={claim.paymentDocId} /> : null}
        </ScrollView>
        <YStack
          gap={spacing.sm}
          paddingHorizontal={20}
          paddingTop={8}
          paddingBottom={20 + insets.bottom}
        >
          <DuncitButton
            testID="payment-failure-retry"
            label={t('mweb.payment.retry')}
            onPress={onRetry}
            size="lg"
            fullWidth
          />
          <DuncitButton
            testID="payment-failure-close"
            label={t('mweb.payment.close')}
            onPress={onClose}
            variant="soft"
            tone="neutral"
            size="lg"
            fullWidth
          />
        </YStack>
      </YStack>
    </YStack>
  );
}
