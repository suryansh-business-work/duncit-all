import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { brandIntegrationReady, brandShippingReady } from '@duncit/utils';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import Fact from '../brand-studio-shared/Fact';
import ToneChip from '../brand-studio-shared/ToneChip';
import type { BrandDetails } from './queries';

const DASH = '—';
const CARD_SX = { ...SURFACE_SX, p: 2 };

function goLiveKey(brand: BrandDetails, ready: boolean) {
  if (brand.live) return 'partners.brandWizard.integration.statusLive';
  if (ready) return 'partners.brandWizard.integration.statusAwaitingApproval';
  if (brand.status === 'APPROVED') return 'partners.brandWizard.integration.statusPending';
  return 'partners.brandWizard.integration.bothRequired';
}

/** Go-live (shipping + Razorpay) and the brand facts. Native twin: brand-list/BrandOverview. */
export default function BrandOverview({ brand, onConnect }: Readonly<{ brand: BrandDetails; onConnect: () => void }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const shiprocket = brand.integrations?.shiprocket?.connected === true;
  const shippingOk = brandShippingReady(brand.shipping_mode, shiprocket);
  const razorpayOk = brand.integrations?.razorpay?.connected === true;
  const ready = brandIntegrationReady({ shipping_mode: brand.shipping_mode, shiprocket_connected: shiprocket, razorpay_connected: razorpayOk });
  const day = (value: string | null) => (value ? formatDate(value) : DASH);
  const chip = (ok: boolean, testId: string) => (
    <ToneChip
      label={t(ok ? 'partners.brandWizard.integration.connected' : 'partners.brandWizard.integration.notConnected')}
      tone={ok ? 'done' : 'neutral'}
      testId={testId}
    />
  );
  const row = { direction: 'row', sx: { alignItems: 'center', justifyContent: 'space-between', gap: 1 } } as const;
  return (
    <Stack spacing={2}>
      <Stack spacing={1.25} sx={CARD_SX} data-testid="brand-go-live">
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>{t('partners.brandDetails.goLiveTitle')}</Typography>
        <Typography variant="body2" sx={{ color: brand.live ? 'success.main' : 'text.primary' }} data-testid="brand-go-live-status">
          {t(goLiveKey(brand, ready))}
        </Typography>
        <Stack {...row}>
          <Fact
            label={t('partners.brandDetails.shipping')}
            value={t(brand.shipping_mode === 'DUNCIT_COURIER' ? 'partners.brandDetails.shippingDuncit' : 'partners.brandDetails.shippingOwn')}
          />
          {chip(shippingOk, 'brand-go-live-shipping')}
        </Stack>
        <Stack {...row}>
          <Fact label={t('partners.brandWizard.integration.razorpayTitle')} value={brand.integrations?.razorpay?.identifier || DASH} />
          {chip(razorpayOk, 'brand-go-live-razorpay')}
        </Stack>
        {!ready && (
          <DuncitButton variant="contained" size="small" onClick={onConnect} sx={{ alignSelf: 'flex-start' }} data-testid="brand-details-connect">
            {t('partners.ecommBrandPage.connectIntegrations')}
          </DuncitButton>
        )}
      </Stack>
      <Stack spacing={1} sx={CARD_SX} data-testid="brand-completion">
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>{t('partners.brandDetails.completion')}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{brand.completion?.percent ?? 0}%</Typography>
        <Fact label={t('partners.brandDetails.brandId')} value={brand.brand_no || DASH} />
        <Fact label={t('partners.brandDetails.submittedAt')} value={day(brand.submitted_at)} />
        <Fact label={t('partners.brandDetails.approvedAt')} value={day(brand.approved_at)} />
        <Fact label={t('partners.brandDetails.liveSince')} value={day(brand.live_since)} />
        <Fact label={t('partners.brandDetails.categories')} value={(brand.product_categories ?? []).join(', ') || DASH} />
        <Fact label={t('partners.brandDetails.contact')} value={brand.contact_email || DASH} />
        {brand.reviewer_notes && <Fact label={t('partners.brandDetails.reviewerNotes')} value={brand.reviewer_notes} />}
      </Stack>
    </Stack>
  );
}
