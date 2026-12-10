import { Box, Stack, Typography } from '@mui/material';
import { MAX_POD_BOOKING_CUTOFF_HOURS, MIN_POD_BOOKING_CUTOFF_HOURS } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import NumberSettingCard from './NumberSettingCard';
import type { PodSettingsSectionProps } from './queries';

/**
 * Venue booking offers — how far a host and a venue may bargain over one
 * booking in the venue chat. One number, the counter offers the booking may
 * carry in all, split equally between the two sides: 6 lets the host counter 3
 * times and the venue 3 times. Even, 2–20, exactly as the server keeps it, so
 * the box refuses anything else rather than saving a number never applied.
 * And the booking cutoff: how many hours before the start a pod's paid guests
 * are counted against the host's minimum (1–168, as the server keeps it).
 */
export default function VenueOfferCounterSettings({ settings, loading, onSave }: Readonly<PodSettingsSectionProps>) {
  const { t } = useTranslation();

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h6" sx={{ fontWeight: 800 }}>
          {t('admin.podSettings.venueOfferGroupTitle')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('admin.podSettings.venueOfferGroupDesc')}
        </Typography>
      </Box>
      <NumberSettingCard
        title={t('admin.podSettings.maxCountersTitle')}
        description={t('admin.podSettings.maxCountersDesc')}
        label={t('admin.podSettings.maxCountersLabel')}
        helperText={t('admin.podSettings.maxCountersMin')}
        invalidText={t('admin.podSettings.maxCountersInvalid')}
        min={2}
        max={20}
        step={2}
        loading={loading}
        value={settings?.venue_offer_max_counters ?? null}
        onSave={(next) => onSave({ venue_offer_max_counters: next })}
      />
      <NumberSettingCard
        title={t('admin.podSettings.bookingCutoffTitle')}
        description={t('admin.podSettings.bookingCutoffDesc')}
        label={t('admin.podSettings.bookingCutoffLabel')}
        helperText={t('admin.podSettings.bookingCutoffMin')}
        invalidText={t('admin.podSettings.bookingCutoffInvalid')}
        min={MIN_POD_BOOKING_CUTOFF_HOURS}
        max={MAX_POD_BOOKING_CUTOFF_HOURS}
        loading={loading}
        value={settings?.pod_booking_cutoff_hours ?? null}
        onSave={(next) => onSave({ pod_booking_cutoff_hours: next })}
        testId="pod-settings-booking-cutoff-hours"
      />
    </Stack>
  );
}
