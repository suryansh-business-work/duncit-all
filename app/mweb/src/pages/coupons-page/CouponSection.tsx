import { Stack, Typography } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import type { WalletCoupon } from '@duncit/utils';
import CouponCard from './CouponCard';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface Props {
  title: string;
  coupons: readonly WalletCoupon[];
  onCopy: (code: string) => void;
  testId: string;
}

/** A heading and its codes; nothing at all when there are none. */
export default function CouponSection({ title, coupons, onCopy, testId }: Readonly<Props>) {
  if (coupons.length === 0) return null;
  return (
    <Stack data-testid={testId} sx={{ gap: `${spacing.cardGap}px`, ...RISE_CHILDREN_SX }}>
      <Typography component="h2" variant="h6" sx={{ fontWeight: 600 }}>
        {title}
      </Typography>
      {coupons.map((coupon) => (
        <CouponCard key={coupon.id} coupon={coupon} onCopy={onCopy} />
      ))}
    </Stack>
  );
}
