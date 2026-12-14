import { useEffect, useRef, useState } from 'react';
import { InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import PricingInclusionLine from '../../components/PricingInclusionLine';
import { commissionText, commissionValue, isCommissionText } from '@duncit/utils';

export interface VenueDeductionsPanelProps {
  active: any;
  onSaveDeductions: (sharePct: number, commissionPct: number | null) => void;
  saving: boolean;
  /** Finance → Default Deductions, shown in the hint and as the empty field's placeholder. */
  defaultCommissionPct?: number;
}

/**
 * The commission Duncit takes from this venue's payout — the review's override
 * of Finance → Default Deductions. Hoisted out of the dialog so that file stays
 * a list of panels (CLAUDE.md rule 9).
 */
export default function VenueDeductionsPanel({
  active,
  onSaveDeductions,
  saving,
  defaultCommissionPct,
}: Readonly<VenueDeductionsPanelProps>) {
  const { t } = useTranslation();
  const [commission, setCommission] = useState('');
  // The venue's own commission; null when it follows Finance → Default Deductions.
  const stored: number | null = active?.venue_commission_override ?? null;

  // Seed once per venue. Reseeding on every `active` identity change would wipe
  // what the reviewer is typing when the parent merges a saved value back in.
  const seededFor = useRef<string | null>(null);
  useEffect(() => {
    if (!active?.id) {
      seededFor.current = null;
      return;
    }
    if (seededFor.current === active.id) return;
    seededFor.current = active.id;
    setCommission(commissionText(stored));
  }, [active, stored]);

  const valid = isCommissionText(commission);
  // Saving is only offered once the field differs from what is stored.
  const unchanged = valid && commissionValue(commission) === stored;
  // Only reachable with a valid field: the button is disabled otherwise.
  const saveDeductions = () => {
    // Venue share is no longer edited here — keep whatever the venue already has
    // and only override the per-venue commission (the default-deduction override).
    onSaveDeductions(Number(active?.venue_share_pct ?? 0), commissionValue(commission));
  };

  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
      <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 800 }}>
        {t('onboarding.venues.venueDeductions')}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('onboarding.venues.venueDeductionsHint', {
          vars: { pct: defaultCommissionPct ?? '—' },
        })}
      </Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 1.5 }}>
        <TextField
          label={t('onboarding.venues.commissionFromVenue')}
          type="number"
          size="small"
          value={commission}
          onChange={(e) => setCommission(e.target.value)}
          placeholder={commissionText(defaultCommissionPct)}
          error={!valid}
          helperText={valid ? undefined : t('onboarding.venues.validation.commissionRange')}
          fullWidth
          slotProps={{
            input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
            inputLabel: { shrink: true },
            htmlInput: {
              min: 0,
              max: 100,
              step: 1,
              'aria-label': t('onboarding.a11y.venueCommissionPercentage'),
            },
          }}
        />
      </Stack>
      <DuncitButton
        variant="outlined"
        size="small"
        onClick={saveDeductions}
        loading={saving}
        disabled={!valid || unchanged}
        sx={{ mt: 1.5 }}
      >
        {t('onboarding.venues.saveDeductions')}
      </DuncitButton>
      {/* Set in the Venues console's editor; shown here so the reviewer sees the whole deal. */}
      <PricingInclusionLine own={active} level="VENUE" />
    </Paper>
  );
}
