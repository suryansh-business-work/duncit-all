import { useState } from 'react';
import { Controller, type Control } from 'react-hook-form';
import type { BookingOffersValues } from '@duncit/forms/schemas';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { InfoTip } from '@/components/InfoTip';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ToggleRow } from '@/components/ToggleRow';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<BookingOffersValues, unknown, BookingOffersValues>;
  disabled: boolean;
}

/**
 * The highlighted Auto-accept switch of Booking offers: when on, a host's
 * opening offer that meets the venue's own minimums is accepted at once and the
 * pod goes live with no reply. Turning it ON first asks the owner to confirm a
 * warning; turning it off needs none. The Tamagui twin of the Partners console's
 * and mWeb's `AutoAcceptField` — the same rule and the same
 * `venueSettings.offers.autoAccept*` copy (rule 27).
 */
export function AutoAcceptToggle({ control, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState<null | (() => void)>(null);
  const label = t('venueSettings.offers.autoAccept');
  return (
    <Controller
      control={control}
      name="auto_accept"
      render={({ field }) => (
        <SurfaceCard
          testID="venue-offer-settings-auto-accept-box"
          gap={6}
          borderWidth={1}
          borderColor="$warning"
        >
          <ToggleRow
            testID="venue-offer-settings-auto-accept"
            label={label}
            hint={t('venueSettings.offers.autoAcceptHint')}
            labelAction={
              <InfoTip
                testID="venue-offer-settings-auto-accept-info"
                title={label}
                text={t('venueSettings.offers.autoAcceptInfo')}
              />
            }
            value={field.value}
            onChange={(next) => {
              if (next) setAsking(() => () => field.onChange(true));
              else field.onChange(false);
            }}
            disabled={disabled}
          />
          <ConfirmDialog
            open={asking !== null}
            testID="venue-offer-settings-auto-accept-warn"
            title={t('venueSettings.offers.autoAcceptWarnTitle')}
            message={t('venueSettings.offers.autoAcceptWarnBody')}
            confirmLabel={t('venueSettings.offers.autoAcceptWarnConfirm')}
            cancelLabel={t('venueSettings.offers.autoAcceptWarnCancel')}
            onConfirm={() => {
              asking?.();
              setAsking(null);
            }}
            onCancel={() => setAsking(null)}
          />
        </SurfaceCard>
      )}
    />
  );
}
