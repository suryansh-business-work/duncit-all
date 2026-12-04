import type { Control } from 'react-hook-form';
import { InputAdornment } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { RhfTextField } from '@duncit/forms';
import { HelpTip } from '@duncit/ui';
import { BOOKING_OFFER_LIMITS, type BookingOffersValues } from '@duncit/forms/schemas';

interface Props {
  control: Control<BookingOffersValues>;
  /** Prefixes the test id. */
  idPrefix: string;
  disabled?: boolean;
}

/**
 * The venue's minimum spend per booking, beside its booking offers (Fees &
 * Minimum Spend): the least one booking's offer must come to — the rate times
 * the minimum guests, times the hours, or the flat price. 0 means none. Create
 * Pod and a host's counter cannot go below it, and the server refuses it too
 * (BELOW_MIN_SPEND). The Partners console and mWeb draw this; the native app has
 * its Tamagui twin.
 */
export default function MinSpendField({ control, idPrefix, disabled = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = t('venueSettings.offers.minSpend');
  return (
    <RhfTextField
      control={control}
      name="min_spend"
      type="number"
      label={label}
      hint={t('venueSettings.offers.minSpendHint')}
      disabled={disabled}
      data-testid={`${idPrefix}-min-spend`}
      slotProps={{
        htmlInput: { min: 0, max: BOOKING_OFFER_LIMITS.amountMax, step: 'any', inputMode: 'decimal' },
        // The longer explanation sits behind an ⓘ; one line stays under the field.
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <HelpTip title={t('venueSettings.offers.minSpendInfo')} label={t('studioMenu.infoButton', { vars: { label } })} />
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
