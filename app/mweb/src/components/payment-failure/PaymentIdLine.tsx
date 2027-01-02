import { useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { DuncitIconButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * Razorpay's payment id, copyable — the reference a buyer reads out to their
 * bank or quotes in a deduction claim. Native twin: the same line, copied
 * through expo-clipboard.
 */
export default function PaymentIdLine({ paymentId }: Readonly<{ paymentId: string }>) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const ok = await copyToClipboard(paymentId);
    if (!ok) logs.mWeb.warn('PaymentFailure', 'copyTransactionId', { reason: 'clipboard unavailable' });
    setCopied(ok);
  };

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid="payment-transaction-id">
      <DuncitIconButton
        size="small"
        color="primary"
        aria-label={t('mweb.payment.copyTransactionId')}
        onClick={() => {
          copy().catch(() => undefined);
        }}
        data-testid="payment-transaction-id-copy"
      >
        <ContentCopyIcon fontSize="small" />
      </DuncitIconButton>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-all' }}>
          {t('mweb.payment.transactionIdLabel', { vars: { id: paymentId } })}
        </Typography>
        <Typography
          variant="caption"
          aria-live="polite"
          data-testid="payment-transaction-id-caption"
          sx={{ display: 'block', color: copied ? 'success.main' : 'text.secondary' }}
        >
          {copied ? t('mweb.payment.transactionIdCopied') : t('mweb.payment.copyTransactionId')}
        </Typography>
      </Box>
    </Stack>
  );
}
