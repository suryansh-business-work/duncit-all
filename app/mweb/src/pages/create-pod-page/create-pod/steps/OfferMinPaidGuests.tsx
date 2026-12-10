import { Controller } from 'react-hook-form';
import { Alert, Stack, TextField } from '@mui/material';
import { OfferPayoutView } from '@duncit/availability-calendar';
import { toDigits } from '@duncit/regex';
import { HelpTip } from '@duncit/ui';
import { minPaidGuestsBounds } from '@duncit/utils';
import { useTranslation } from '../../../../i18n/useTranslation';
import type { CreatePodForm } from '../create-pod.types';
import { useOfferPayout } from '../useOfferPayout';

interface Props {
  form: CreatePodForm;
}

/**
 * A paid pod's offer to a venue that is not the host's own: the fewest paid
 * guests it goes ahead with (optional, 1 to the spots less the host's own seat;
 * what happens below it sits behind the info button), then the host's private
 * payout at that minimum and with every seat sold, worked out by the server as
 * the ticket price and the minimum are typed. Native twin: MinPaidGuestsField +
 * OfferPayoutAnswer.
 */
export default function OfferMinPaidGuests({ form }: Readonly<Props>) {
  const { t } = useTranslation();
  const answer = useOfferPayout(form);
  const { max } = minPaidGuestsBounds(form.watch('no_of_spots'));
  const typed = Number(form.watch('min_paid_guests')) || null;
  const label = t('availability.agreement.minPaidGuests');

  return (
    <Stack spacing={1.5} data-testid="create-pod-min-paid-guests">
      {max > 0 && (
        <Controller
          control={form.control}
          name="min_paid_guests"
          render={({ field, fieldState }) => (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
              <TextField
                fullWidth
                data-testid="create-pod-min-paid-guests-input"
                label={label}
                value={field.value}
                onChange={(e) => field.onChange(toDigits(e.target.value))}
                onBlur={field.onBlur}
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                error={!!fieldState.error}
                helperText={fieldState.error?.message || t('availability.agreement.minPaidGuestsHint', { vars: { max } })}
              />
              <HelpTip title={t('availability.agreement.minPaidGuestsInfo')} label={t('studioMenu.infoButton', { vars: { label } })} />
            </Stack>
          )}
        />
      )}
      {answer.error && <Alert severity="error">{t('availability.offers.quoteFailed')}</Alert>}
      {answer.refused && (
        <Alert severity="warning" data-testid="create-pod-payout-refused">
          {answer.message ?? t('availability.offers.quoteFailed')}
        </Alert>
      )}
      <OfferPayoutView payout={answer.payout} loading={answer.loading} minPaidGuests={typed} />
    </Stack>
  );
}
