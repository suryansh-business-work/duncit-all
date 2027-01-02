import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';

import { DrawnTick } from '@/animations/DrawnTick';
import { PageRise } from '@/animations/PageRise';
import { RollingNumber } from '@/animations/RollingNumber';
import { DuncitButton } from '@/components/DuncitButton';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TwoToneHeading } from '@/components/TwoToneHeading';
import type { GiftCardPayment } from '@/hooks/useGiftCardCheckout';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { formatMoney } from '@/utils/checkout-math';
import { formatDateTime } from '@/utils/date-format';
import { toErrorMessage } from '@/utils/errors';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { spacing } from '@duncit/auth-tokens';

interface Props {
  payment: NonNullable<GiftCardPayment>;
  /** The recipient the card was emailed to; empty when the buyer kept it. */
  recipientEmail: string;
  onDownloadInvoice: () => Promise<void>;
  onHome: () => void;
  onMyCards: () => void;
  /** Printed cards: printed and sent by courier, followed in Orders. */
  printed?: boolean;
}

/** Purchase success — the card is created and emailed by the server, so this
 * panel only says where it went and hands over the receipt (rule 27 twin). The
 * look matches the checkout success: a tick drawn on its tonal disc. It owns
 * its scroll so Home and the next place to go can be pinned under it. */
export function GiftCardPurchaseSuccess({
  payment,
  recipientEmail,
  onDownloadInvoice,
  onHome,
  onMyCards,
  printed = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invoiceLabel = t('mweb.checkout.downloadInvoice');
  const emailBody = recipientEmail
    ? t('mweb.giftCards.successGiftBody', { vars: { email: recipientEmail } })
    : t('mweb.giftCards.successSelfBody');
  const body = printed ? t('mweb.giftCards.successPrintedBody') : emailBody;
  const barRoom = useMeasuredHeight();

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      await onDownloadInvoice();
    } catch (e) {
      setError(toErrorMessage(e, t('mweb.checkout.errorInvoiceDownload')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <YStack flex={1}>
      <PageRise>
        <RefreshScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            paddingHorizontal: spacing.screen,
            paddingBottom: barRoom.height,
          }}
        >
          <YStack testID="gift-card-purchase-success" alignItems="center" gap={16}>
            <YStack
              width={80}
              height={80}
              borderRadius={40}
              alignItems="center"
              justifyContent="center"
              backgroundColor="$primarySoft"
            >
              <DrawnTick size={56} label={t('mweb.paymentLottie.paymentSuccessful')} />
            </YStack>
            <YStack gap={8} alignItems="center">
              <TwoToneHeading lead={t('mweb.giftCards.successTitle')} align="center" />
              <Text testID="gift-card-success-body" fontSize={14} color="$muted" textAlign="center">
                {body}
              </Text>
            </YStack>
            <SurfaceCard alignSelf="stretch" gap={10}>
              <Row label={t('mweb.checkout.invoiceLabel')} value={payment.invoice_no ?? '—'} />
              <Row
                label={t('mweb.checkout.amountPaid')}
                value={formatMoney(payment.currency_symbol, payment.total)}
                bold
              />
              <Row
                label={t('mweb.checkout.paidOn')}
                value={formatDateTime(payment.paid_at ?? payment.created_at)}
              />
            </SurfaceCard>
            {error ? (
              <Text testID="gift-card-invoice-error" role="alert" fontSize={13} color="$danger">
                {error}
              </Text>
            ) : null}
            <XStack
              alignSelf="stretch"
              testID="gift-card-download-invoice"
              role="button"
              aria-label={invoiceLabel}
              aria-disabled={busy}
              aria-busy={busy}
              tabIndex={0}
              onPress={
                busy
                  ? undefined
                  : () => {
                      download().catch(() => undefined);
                    }
              }
              alignItems="center"
              justifyContent="center"
              gap={8}
              minHeight={52}
              paddingVertical={spacing.xs}
              borderRadius={999}
              backgroundColor="$primarySoft"
              opacity={busy ? 0.6 : 1}
              pressStyle={PRESS_STYLE.control}
            >
              {busy ? (
                <Spinner size="small" color="$color" />
              ) : (
                <MaterialIcons name="download" size={18} color={ink} />
              )}
              <Text flexShrink={1} textAlign="center" fontSize={15} fontWeight="600" color="$color">
                {busy ? t('mweb.checkout.preparing') : invoiceLabel}
              </Text>
            </XStack>
          </YStack>
        </RefreshScrollView>
      </PageRise>
      <PinnedBottomBar testID="gift-card-success-bar" onLayout={barRoom.onLayout}>
        <DuncitButton
          testID="gift-card-success-home"
          label={t('mweb.checkout.home')}
          variant="soft"
          tone="neutral"
          size="lg"
          onPress={onHome}
        />
        <YStack flex={1}>
          <PrimaryButton
            testID="gift-card-success-my-cards"
            label={printed ? t('mweb.giftCards.viewMyOrders') : t('mweb.giftCards.viewMyCards')}
            onPress={onMyCards}
          />
        </YStack>
      </PinnedBottomBar>
    </YStack>
  );
}

function Row({
  label,
  value,
  bold = false,
}: Readonly<{ label: string; value: string; bold?: boolean }>) {
  return (
    <XStack justifyContent="space-between" gap={12}>
      <Text fontSize={14} color="$muted">
        {label}
      </Text>
      {/* Only the amount paid is bold: its digits roll. */}
      {bold ? (
        <RollingNumber
          value={value}
          fontSize={14}
          lineHeight={20}
          fontWeight="700"
          color="$color"
        />
      ) : (
        <Text flexShrink={1} fontSize={14} fontWeight="600" color="$color" textAlign="right">
          {value}
        </Text>
      )}
    </XStack>
  );
}
