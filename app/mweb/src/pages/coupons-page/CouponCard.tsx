import { Box, Card, Chip, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopyRounded';
import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { formatMoney, showsCountdown, type WalletCoupon } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import CouponCountdown from './CouponCountdown';

interface Props {
  coupon: WalletCoupon;
  onCopy: (code: string) => void;
}

/** The dashed soft pill the code sits in. */
const CODE_SX = {
  flex: 1,
  minWidth: 0,
  display: 'flex',
  alignItems: 'center',
  minHeight: 44,
  px: 2,
  borderRadius: 999,
  border: '1.5px dashed',
  borderColor: 'divider',
  bgcolor: 'action.hover',
} as const;

/** One code: what it takes off, how long it has, and the button that copies it. Native twin: components/coupons/CouponCard. */
export default function CouponCard({ coupon, onCopy }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const title = coupon.offer_title ?? coupon.description;
  return (
    <Card data-testid={`coupon-${coupon.code}`} sx={{ p: `${spacing.card}px` }}>
      <Stack spacing={1}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 600 }}>
            {title}
          </Typography>
          <Chip size="small" color="primary" label={t('mweb.coupons.off', { vars: { pct: coupon.discount_pct } })} />
        </Stack>
        {coupon.offer_message ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {coupon.offer_message}
          </Typography>
        ) : null}
        {coupon.min_order_amount > 0 ? (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('mweb.coupons.minOrder', { vars: { amount: formatMoney(coupon.min_order_amount) } })}
          </Typography>
        ) : null}
        {showsCountdown(coupon, Date.now()) ? <CouponCountdown endsAt={coupon.ends_at} /> : null}
        {!showsCountdown(coupon, Date.now()) && coupon.valid_until ? (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('mweb.coupons.validTill', { vars: { date: formatDateTime(coupon.valid_until) } })}
          </Typography>
        ) : null}
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Box sx={CODE_SX}>
            <Typography noWrap sx={{ fontWeight: 700, letterSpacing: 2 }}>
              {coupon.code}
            </Typography>
          </Box>
          <DuncitButton
            variant="contained"
            startIcon={<ContentCopyIcon />}
            aria-label={t('mweb.coupons.copyCode', { vars: { code: coupon.code } })}
            data-testid={`coupon-copy-${coupon.code}`}
            onClick={() => onCopy(coupon.code)}
          >
            {t('mweb.coupons.copy')}
          </DuncitButton>
        </Stack>
      </Stack>
    </Card>
  );
}
