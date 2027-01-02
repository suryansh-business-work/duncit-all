import { Box, Chip, Stack, Typography } from '@mui/material';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import { DuncitButton } from '@duncit/buttons';
import type { AvailableCoupon } from './queries';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';
import { formatMoney } from './checkoutMath';

interface Props {
  open: boolean;
  coupons: AvailableCoupon[];
  currency: string;
  onClose: () => void;
  onPick: (code: string) => void;
}

/** Available-coupons sheet for checkout — lists the active global + pod coupons
 * from the admin panel, each with its own Apply (B2-#3). */
export default function CouponsDialog({ open, coupons, currency, onClose, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog
      testId="coupons-sheet"
      maxWidth="xs"
      open={open}
      title={t('mweb.checkout.couponsTitle')}
      onClose={onClose}
    >
      {coupons.length === 0 ? (
        <Typography
          data-testid="coupons-empty"
          variant="body2"
          sx={{ color: 'text.secondary', py: 3, textAlign: 'center' }}
        >
          {t('mweb.checkout.couponsEmpty')}
        </Typography>
      ) : (
        <Stack spacing={3} sx={{ pb: 1 }}>
          {coupons.map((coupon) => (
            <Stack key={coupon.id} data-testid={`coupon-card-${coupon.code}`} spacing={1}>
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                <LocalOfferIcon fontSize="small" color="primary" />
                <Typography
                  variant="subtitle2"
                  sx={{
                    fontWeight: 700,
                    flex: 1,
                    minWidth: 0,
                    wordBreak: 'break-word',
                  }}
                >
                  {coupon.code}
                </Typography>
                <Chip
                  size="small"
                  label={t('mweb.checkout.couponPercentOff', {
                    vars: { pct: coupon.discount_pct },
                  })}
                  sx={{
                    bgcolor: 'var(--duncit-soft)',
                    color: 'success.main',
                    fontWeight: 700,
                  }}
                />
              </Stack>
              <Box sx={{ typography: 'caption', color: 'text.secondary' }}>
                {coupon.description ||
                  (coupon.scope === 'POD' ? t('mweb.checkout.couponForPod') : t('mweb.checkout.couponAllPods'))}
                {coupon.min_order_amount > 0
                  ? ` · ${t('mweb.checkout.couponMin', { vars: { amount: formatMoney(currency, coupon.min_order_amount) } })}`
                  : ''}
              </Box>
              <DuncitButton
                data-testid={`coupon-pick-${coupon.code}`}
                fullWidth
                aria-label={t('mweb.checkout.couponPickAria', {
                  vars: { code: coupon.code },
                })}
                onClick={() => onPick(coupon.code)}
                sx={{
                  minHeight: 44,
                  borderRadius: 999,
                  color: 'text.primary',
                  bgcolor: 'var(--duncit-soft)',
                }}
              >
                {t('mweb.checkout.couponApply')}
              </DuncitButton>
            </Stack>
          ))}
        </Stack>
      )}
    </ResponsiveDialog>
  );
}
