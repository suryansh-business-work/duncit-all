import type { Control, FieldValues, Path } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { RhfTextField } from '@duncit/forms';
import { HelpTip } from '@duncit/ui';
import { minPaidGuestsBounds } from '@duncit/utils';
import { POD_TICKET_PRICE_MAX, type PodTermsValues } from './pod-terms';

interface Props<T extends FieldValues & PodTermsValues> {
  control: Control<T>;
  /** The pod's spots: the minimum runs from 1 to the spots less the host's own seat. */
  spots: number;
}

/**
 * The pod's own terms a host may change beside a counter or an accept, as two
 * grid cells: the ticket price and the minimum paid guests (with what happens
 * below it behind the info button). A pod with one spot has no seat that pays,
 * so it asks no minimum. The Tamagui twin lives in the native app.
 */
export default function PodTermsFields<T extends FieldValues & PodTermsValues>({ control, spots }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const { max } = minPaidGuestsBounds(spots);
  const minLabel = t('availability.agreement.minPaidGuests');
  return (
    <>
      <Grid size={{ xs: 12, sm: 6 }}>
        <RhfTextField
          control={control}
          name={'ticket_price' as Path<T>}
          type="number"
          label={t('availability.agreement.ticketPrice')}
          hint={t('availability.agreement.ticketPriceHint')}
          slotProps={{ htmlInput: { min: 1, max: POD_TICKET_PRICE_MAX, step: 1, inputMode: 'numeric' } }}
        />
      </Grid>
      {max > 0 && (
        <Grid size={{ xs: 12, sm: 6 }}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
            <RhfTextField
              control={control}
              name={'min_paid_guests' as Path<T>}
              type="number"
              label={minLabel}
              hint={t('availability.agreement.minPaidGuestsHint', { vars: { max } })}
              slotProps={{ htmlInput: { min: 1, max, step: 1, inputMode: 'numeric' } }}
            />
            <HelpTip title={t('availability.agreement.minPaidGuestsInfo')} label={t('studioMenu.infoButton', { vars: { label: minLabel } })} />
          </Stack>
        </Grid>
      )}
    </>
  );
}
