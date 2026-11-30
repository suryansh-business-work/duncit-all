import { Navigate } from 'react-router';
import { Card, CardContent, Skeleton, Stack } from '@mui/material';
import PercentRoundedIcon from '@mui/icons-material/PercentRounded';
import { MyPricingInclusionCard } from '@duncit/availability-calendar';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import { useUserInfo } from '../../user-info/useUserInfo';

/**
 * Host Options → Venue Offer Pricing: whether the prices this host offers
 * venues already include the venue's GST and Duncit's commission, or have them
 * added on top. Their own setting wins over the venue's; a change prices only
 * new offers. The same card as the Partners console and the native app.
 */
export default function HostOfferPricingPage() {
  const { t } = useTranslation();
  const { me, loading } = useUserInfo();
  const isHost = (me?.roles ?? []).includes('HOST');

  if (!loading && !isHost) return <Navigate to="/" replace />;

  return (
    <Stack spacing={2.5} sx={{ p: 2, maxWidth: 760, mx: 'auto', width: '100%' }} data-testid="host-offer-pricing-page">
      <StudioPageHeader icon={<PercentRoundedIcon fontSize="small" />} title={t('mweb.studioOptions.hostOfferPricing')} />
      {loading ? (
        <Skeleton variant="rounded" height={200} data-testid="host-offer-pricing-page-loading" />
      ) : (
        <Card sx={{ overflow: 'visible' }}>
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <MyPricingInclusionCard />
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
