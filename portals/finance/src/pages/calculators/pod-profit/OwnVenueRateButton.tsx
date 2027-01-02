import { Button } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { POD_CALCULATOR_DEFAULTS } from './useCalculatorDefaults';

interface CalculatorRate {
  financeSettings: { default_own_venue_commission_pct: number | null } | null;
}

/**
 * Re-prices the calculation for a pod at the host's own venue: Duncit's higher
 * commission, and nothing paid to a venue. Shown only while that rate is set.
 */
export default function OwnVenueRateButton({ onApply }: Readonly<{ onApply: (pct: number) => void }>) {
  const { t } = useTranslation();
  const { data } = useQuery<CalculatorRate>(POD_CALCULATOR_DEFAULTS, { fetchPolicy: 'cache-first' });
  const pct = data?.financeSettings?.default_own_venue_commission_pct ?? null;
  if (pct === null) return null;

  return (
    <Button size="small" variant="outlined" sx={{ alignSelf: 'flex-start' }} onClick={() => onApply(pct)}>
      {t('finance.calculators.useOwnVenueRate', { vars: { pct } })}
    </Button>
  );
}
