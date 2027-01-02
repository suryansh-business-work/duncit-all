import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { fetchPaymentInvoice, shareOrderDocument } from '@/hooks/order-document';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  paymentId: string;
  /** The checkout's first shipment — its number names the saved file. */
  orderNo: string;
}

/** Duncit's invoice for a checkout's payment, handed to the share sheet; a
 * failure is said under the button. mWeb twin: CheckoutInvoiceButton. */
export function CheckoutInvoiceButton({ paymentId, orderNo }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const download = async () => {
    setBusy(true);
    setError('');
    const notice = await shareOrderDocument(() => fetchPaymentInvoice(paymentId, orderNo), t);
    setError(notice?.text ?? '');
    setBusy(false);
  };

  return (
    <YStack gap={4} alignItems="flex-start">
      <DuncitButton
        label={t('mweb.podShopOrders.invoice')}
        variant="outline"
        size="sm"
        icon={<MaterialIcons name="download" size={16} color={primary} />}
        loading={busy}
        testID={`checkout-invoice-${paymentId}`}
        onPress={() => fireAndForget(download())}
      />
      {error ? (
        <Text role="alert" fontSize={12} color="$danger" testID="checkout-invoice-error">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}
