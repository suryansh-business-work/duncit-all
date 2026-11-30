import { Card, CardContent, Stack } from '@mui/material';
import { MyPricingInclusionCard } from '@duncit/availability-calendar';
import { useTranslation } from '@duncit/shell';
import StudioPageHeader from '../../components/studio/StudioPageHeader';

/**
 * Host Options > Venue Offer Pricing: whether the prices the signed-in host
 * offers venues already include the venue's GST and Duncit's commission, or
 * have them added on top. Always their own setting; `/host/*` is already kept
 * to hosts by SectionGate, and the server lets only a HOST save it. The same
 * card mWeb and the native app show.
 */
export default function HostOfferPricingPage() {
  const { t } = useTranslation();
  return (
    <Stack spacing={2.5} sx={{ width: '100%', maxWidth: 760 }} data-testid="host-offer-pricing-page">
      <StudioPageHeader title={t('mweb.studioOptions.hostOfferPricing')} hint={t('mweb.studioOptions.hostOfferPricingHint')} />
      <Card variant="outlined">
        <CardContent>
          <MyPricingInclusionCard />
        </CardContent>
      </Card>
    </Stack>
  );
}
