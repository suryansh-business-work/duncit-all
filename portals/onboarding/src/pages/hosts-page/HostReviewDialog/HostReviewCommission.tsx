import { Paper, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { VenuePricingInclusion } from '@duncit/utils';
import PricingInclusionLine from '../../../components/PricingInclusionLine';
import CommissionInput from './CommissionInput';

interface Props {
  /** The host's own commission; null when they follow the default. 0 is a real 0%. */
  value: number | null;
  /** The same for pods at the host's own venue. */
  ownValue: number | null;
  /** The host's venue-offer pricing switches, shown read-only (the Hosts console edits them). */
  pricing?: Partial<VenuePricingInclusion> | null;
  /** Finance → Default Deductions, the % settlement applies without an override. */
  defaultPct: number;
  /** Finance's own-venue default; null while own-venue pods are not offered. */
  defaultOwnPct: number | null;
  saving: boolean;
  onSave: (pct: number | null) => Promise<boolean>;
  onSaveOwn: (pct: number | null) => Promise<boolean>;
}

/**
 * Duncit's two commissions on this host's payouts — at a Duncit approved venue
 * and at their own venue — each saved on blur. Both optional: left empty the
 * host follows Finance → Default Deductions, and 0 is a real 0%.
 */
export default function HostReviewCommission({ value, ownValue, pricing, defaultPct, defaultOwnPct, saving, onSave, onSaveOwn }: Readonly<Props>) {
  const { t } = useTranslation();
  const defaultHint = (pct: number) => t('onboarding.hosts.commissionHint', { vars: { pct } });

  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }} data-testid="review-host-commission">
      <Typography variant="subtitle2" component="h3" sx={{
        fontWeight: 800
      }}>
        {t('onboarding.hosts.commissionTitle')}
      </Typography>
      <Typography
        variant="caption"
        sx={{
          color: "text.secondary",
          display: "block"
        }}>
        {t('onboarding.hosts.commissionByVenueIntro')}
      </Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 1.5, alignItems: 'flex-start' }}>
        <CommissionInput
          label={t('onboarding.hosts.commissionDuncitVenue')}
          ariaLabel="Host commission percentage"
          value={value}
          placeholderPct={defaultPct}
          hint={defaultHint(defaultPct)}
          saving={saving}
          onSave={onSave}
        />
        <CommissionInput
          label={t('onboarding.hosts.commissionOwnVenue')}
          ariaLabel="External venue commission percentage"
          value={ownValue}
          placeholderPct={defaultOwnPct}
          hint={defaultOwnPct === null ? t('onboarding.hosts.commissionOwnVenueNoDefault') : defaultHint(defaultOwnPct)}
          saving={saving}
          onSave={onSaveOwn}
        />
      </Stack>
      {saving && (
        <Typography variant="caption" role="status" data-testid="commission-saving" sx={{
          color: "text.secondary"
        }}>
          {t('onboarding.hosts.commissionSaving')}
        </Typography>
      )}
      <PricingInclusionLine own={pricing} level="HOST" />
    </Paper>
  );
}
