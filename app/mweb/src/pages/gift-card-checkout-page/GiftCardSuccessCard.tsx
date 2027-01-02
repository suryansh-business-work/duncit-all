import { useNavigate } from 'react-router';
import { Box, Card, Stack, Typography } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import { DuncitButton } from '@duncit/buttons';
import { formatMoney } from '@duncit/utils';
import TwoToneHeading from '../../components/TwoToneHeading';
import { RISE_IN_SX } from '../../components/motion/riseChildren';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import { useTranslation } from '../../i18n/useTranslation';
import type { CheckoutPaymentRow } from '../checkout-page/queries';
import { AMOUNT_SX } from '../../utils/lineSx';
import PaymentLottie from '../../components/PaymentLottie';
import RollingNumber from '../../components/motion/RollingNumber';

interface GiftCardSuccessCardProps {
  payment: CheckoutPaymentRow;
  gift: boolean;
  recipientEmail: string;
  /** Printed cards: they are printed and sent by courier, tracked in Orders. */
  printed?: boolean;
}

/** The tonal disc the success tick is drawn on. */
const CHECK_DISC_SX = {
  width: 80,
  height: 80,
  mx: 'auto',
  borderRadius: '50%',
  display: 'grid',
  placeItems: 'center',
  bgcolor: (theme: Theme) => alpha(theme.palette.primary.main, 0.12),
} as const;

/** A soft, ink-coloured action beside or under the main one. */
const SOFT_SX = { bgcolor: 'action.hover' } as const;

/** Purchase confirmation — emailed cards say to whose inbox; printed cards say
 * they are on their way to being printed and shipped, tracked in Orders. Home
 * and the next place to go are pinned to the foot. */
export default function GiftCardSuccessCard({ payment, gift, recipientEmail, printed = false }: Readonly<GiftCardSuccessCardProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const emailBody = gift
    ? t('mweb.giftCards.successGiftBody', { vars: { email: recipientEmail } })
    : t('mweb.giftCards.successSelfBody');
  const body = printed ? t('mweb.giftCards.successPrintedBody') : emailBody;
  const openTab = (tab: string) => () => navigate(`/gift-cards?selectedtab=${tab}`, { replace: true });

  return (
    <Stack
      data-testid="gift-card-purchase-success"
      spacing={2.5}
      sx={{ maxWidth: 540, mx: 'auto', pt: 3, pb: PINNED_BAR_ROOM, textAlign: 'center' }}
    >
      <Box sx={{ ...CHECK_DISC_SX, ...RISE_IN_SX }}>
        <PaymentLottie variant="success" size={56} brand />
      </Box>
      <Stack spacing={1} sx={RISE_IN_SX}>
        <TwoToneHeading lead={t('mweb.giftCards.successTitle')} align="center" />
        <Typography data-testid="gift-card-success-body" variant="body2" sx={{ color: 'text.secondary' }}>
          {body}
        </Typography>
      </Stack>
      <Card sx={{ p: 2, textAlign: 'left', ...RISE_IN_SX }}>
        <Stack spacing={1}>
          <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('mweb.checkout.amountPaid')}
            </Typography>
            <Typography sx={{ ...AMOUNT_SX, fontWeight: 700 }}>
              <RollingNumber value={formatMoney(payment.total, { symbol: payment.currency_symbol })} />
            </Typography>
          </Stack>
          <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('mweb.checkout.paymentId')}
            </Typography>
            <Typography variant="body2" noWrap sx={{ fontFamily: 'monospace', minWidth: 0 }}>
              {payment.payment_id}
            </Typography>
          </Stack>
        </Stack>
      </Card>
      {!printed && (
        <DuncitButton data-testid="gift-card-success-orders" size="large" fullWidth color="inherit" sx={SOFT_SX} onClick={openTab('orders')}>
          {t('mweb.giftCards.viewMyOrders')}
        </DuncitButton>
      )}
      <PinnedBottomBar testId="gift-card-success-bar">
        <DuncitButton data-testid="gift-card-success-home" size="large" color="inherit" sx={SOFT_SX} onClick={() => navigate('/')}>
          {t('mweb.checkout.home')}
        </DuncitButton>
        <DuncitButton
          data-testid={printed ? 'gift-card-success-orders' : 'gift-card-success-my-cards'}
          variant="contained"
          size="large"
          fullWidth
          onClick={openTab(printed ? 'orders' : 'mycards')}
        >
          {printed ? t('mweb.giftCards.viewMyOrders') : t('mweb.giftCards.viewMyCards')}
        </DuncitButton>
      </PinnedBottomBar>
    </Stack>
  );
}
