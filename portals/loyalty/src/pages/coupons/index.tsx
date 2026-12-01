import { CouponDetailPage as CouponDetail, CouponsPage as CouponList } from '@duncit/coupons';
import { useCanWrite } from '../../lib/roles';

/** Every discount code. The analyst seat reads it without the buttons; the server refuses it the writes either way. */
export function CouponsPage() {
  return <CouponList canWrite={useCanWrite()} />;
}

/** One code: its rules, what it has taken off orders and who used it. */
export function CouponDetailPage() {
  return <CouponDetail canWrite={useCanWrite()} />;
}
