import { useState } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { Alert, FormControlLabel, FormHelperText, Stack, Switch, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { ConfirmDialog } from '@duncit/dialogs';
import { HelpTip } from '@duncit/ui';
import type { BookingOffersValues } from '@duncit/forms/schemas';

interface Props {
  control: Control<BookingOffersValues>;
  /** Prefixes the test ids. */
  idPrefix: string;
  disabled?: boolean;
}

/**
 * The highlighted Auto-accept switch (Fees & Minimum Spend > Booking offers):
 * when on, a host's opening offer that meets the venue's own minimum business
 * (for that basis) and minimum spend is accepted at once and the pod goes live
 * with no reply from the venue. Turning it ON first shows a warning the owner
 * must confirm; turning it off needs no confirmation. The server re-checks the
 * switch inside the booking lock, so a change mid-offer is never missed. The
 * Partners console and mWeb draw this; the native app has its Tamagui twin.
 */
export default function AutoAcceptField({ control, idPrefix, disabled = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState<null | (() => void)>(null);
  const label = t('venueSettings.offers.autoAccept');
  const hintId = `${idPrefix}-auto-accept-hint`;
  return (
    <Controller
      control={control}
      name="auto_accept"
      render={({ field: { ref, value, onChange, onBlur } }) => (
        <Alert severity="warning" variant="outlined" icon={false} role="group" aria-label={label} data-testid={`${idPrefix}-auto-accept`}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            <Stack>
              <FormControlLabel
                control={
                  <Switch
                    checked={value}
                    disabled={disabled}
                    onBlur={onBlur}
                    onChange={(event) => {
                      if (event.target.checked) setAsking(() => () => onChange(true));
                      else onChange(false);
                    }}
                    slotProps={{ input: { ref, 'aria-describedby': hintId } }}
                  />
                }
                label={<Typography sx={{ fontWeight: 700 }}>{label}</Typography>}
              />
              <FormHelperText id={hintId} sx={{ mt: -0.5, ml: 0 }}>
                {t('venueSettings.offers.autoAcceptHint')}
              </FormHelperText>
            </Stack>
            <HelpTip title={t('venueSettings.offers.autoAcceptInfo')} label={t('studioMenu.infoButton', { vars: { label } })} />
          </Stack>
          <ConfirmDialog
            open={asking !== null}
            title={t('venueSettings.offers.autoAcceptWarnTitle')}
            message={t('venueSettings.offers.autoAcceptWarnBody')}
            confirmLabel={t('venueSettings.offers.autoAcceptWarnConfirm')}
            cancelLabel={t('venueSettings.offers.autoAcceptWarnCancel')}
            confirmColor="warning"
            onConfirm={() => {
              asking?.();
              setAsking(null);
            }}
            onClose={() => setAsking(null)}
          />
        </Alert>
      )}
    />
  );
}
