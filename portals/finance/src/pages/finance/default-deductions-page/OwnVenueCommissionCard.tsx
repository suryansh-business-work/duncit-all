import { Alert, Card, CardContent, FormControlLabel, Switch, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import DeductionSlider from './DeductionSlider';

interface Props {
  /** Finance's own-venue commission; null while hosts cannot use their own venue. */
  value: number | null;
  /** The commission on a Duncit approved venue, which this one is meant to exceed. */
  duncitVenuePct: number;
  onChange: (next: number | null) => void;
}

/**
 * Whether hosts may publish pods at a venue of their own, and what Duncit takes
 * from those. Off by default: switched on, it starts at the Duncit venue rate so
 * the admin sets the higher one they mean before saving.
 */
export default function OwnVenueCommissionCard({ value, duncitVenuePct, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const offered = value !== null;

  return (
    <Card variant="outlined" data-testid="own-venue-commission-card">
      <CardContent>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
          {t('finance.defaultDeductions.ownVenueTitle')}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
          {t('finance.defaultDeductions.ownVenueSubtitle')}
        </Typography>
        <FormControlLabel
          sx={{ mt: 1 }}
          control={<Switch checked={offered} onChange={(_, on) => onChange(on ? duncitVenuePct : null)} />}
          label={t('finance.defaultDeductions.ownVenueSwitch')}
        />
        {offered && (
          <>
            <DeductionSlider
              testId="deduction-default_own_venue_commission_pct"
              label={t('finance.defaultDeductions.ownVenueCommission')}
              value={value}
              onChange={onChange}
            />
            {value <= duncitVenuePct && (
              <Alert severity="warning">{t('finance.defaultDeductions.ownVenueNotHigher', { vars: { pct: duncitVenuePct } })}</Alert>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
