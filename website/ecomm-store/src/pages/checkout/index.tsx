import { Link as RouterLink } from 'react-router';
import { Box, Link, Typography } from '@mui/material';
import FmdGoodOutlinedIcon from '@mui/icons-material/FmdGoodOutlined';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { DuncitButton } from '@duncit/buttons';
import { Loader } from '@duncit/ui';

import { useCart } from '../../app/providers/CartProvider';
import { EmptyState } from '../../components/EmptyState';
import { LocationNeeded } from '../../components/LocationNeeded';
import { WITH_SUMMARY_SX } from '../../components/SummaryPanel';
import { paths } from '../../lib/paths';
import { usePincode } from '../../lib/usePincode';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { AddressStep } from './address-step';
import { CheckoutProgress } from './CheckoutProgress';
import { CheckoutStep, type StepState } from './CheckoutStep';
import { CheckoutSummary } from './CheckoutSummary';
import { ContactStep } from './ContactStep';
import { PaymentStep } from './payment-step';
import { ReviewStep } from './ReviewStep';
import { addressLine, contactLine } from './stepLines';
import { useCheckoutQuote } from './useCheckoutQuote';
import { STEPS, useCheckoutState } from './useCheckoutState';

const STEP_KEYS: Record<(typeof STEPS)[number], string> = {
  contact: 'ecommStore.checkout.step.contact',
  address: 'ecommStore.checkout.step.address',
  payment: 'ecommStore.checkout.step.payment',
  review: 'ecommStore.checkout.step.review',
};

const PROGRESS_KEYS: Record<(typeof STEPS)[number], string> = {
  contact: 'ecommStore.checkout.progress.contact',
  address: 'ecommStore.checkout.progress.address',
  payment: 'ecommStore.checkout.progress.payment',
  review: 'ecommStore.checkout.progress.review',
};

const stateOf = (index: number, current: number): StepState => {
  if (index < current) return 'done';
  return index === current ? 'open' : 'ahead';
};

/** /checkout: contact, address, payment and review, one step at a time, with the order beside them. */
export function CheckoutPage() {
  const { t } = useStoreT();
  const { cart, loading } = useCart();
  const controls = useCheckoutState();
  const quoteState = useCheckoutQuote(controls);
  const [pincode] = usePincode();
  usePageSeo(t('ecommStore.checkout.title'));
  if (loading && !cart) return <Loader label={t('ecommStore.common.loading')} />;
  if (!cart || cart.item_count === 0) {
    return (
      <EmptyState
        icon={<ShoppingBagOutlinedIcon />}
        title={t('ecommStore.cart.emptyTitle')}
        body={t('ecommStore.cart.emptyBody')}
        action={
          <DuncitButton component={RouterLink} to={paths.shop} variant="contained">
            {t('ecommStore.cart.startShopping')}
          </DuncitButton>
        }
      />
    );
  }
  if (!pincode) {
    return <EmptyState icon={<FmdGoodOutlinedIcon />} title={t('ecommStore.deliverTo.askTitle')} action={<LocationNeeded />} />;
  }
  const { step } = controls.state;
  const bodies = [
    <ContactStep key="contact" controls={controls} />,
    <AddressStep key="address" controls={controls} />,
    <PaymentStep key="payment" controls={controls} quoteState={quoteState} />,
    quoteState.quote ? <ReviewStep key="review" controls={controls} quote={quoteState.quote} /> : null,
  ];
  const answers = [contactLine(controls.state.contact), addressLine(controls.state.address), '', ''];
  return (
    <Box>
      <Link component={RouterLink} to={paths.cart} sx={{ color: T.subtle, fontSize: '0.9375rem' }}>
        {t('ecommStore.checkout.backToCart')}
      </Link>
      <Typography variant="h1" sx={{ pt: '20px' }}>
        {t('ecommStore.checkout.title')}
      </Typography>
      <CheckoutProgress labels={STEPS.map((name) => t(PROGRESS_KEYS[name]))} current={step} />
      <Box sx={{ ...WITH_SUMMARY_SX, pt: { xs: '16px', md: '24px' } }}>
        <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0 }}>
          {STEPS.map((name, index) => (
            <CheckoutStep key={name} title={t(STEP_KEYS[name])} state={stateOf(index, step)} answer={answers[index]} onChange={() => controls.goTo(index)}>
              {bodies[index]}
            </CheckoutStep>
          ))}
        </Box>
        <CheckoutSummary cart={cart} quoteState={quoteState} />
      </Box>
    </Box>
  );
}
