import { Controller } from 'react-hook-form';
import { Box, Chip, FormHelperText, Stack, Typography } from '@mui/material';
import { requiredLabel } from '../../../../forms/components/requiredLabel';
import { useTranslation } from '../../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../../theme';
import type { CreatePodForm, CreatePodVenue } from '../create-pod.types';
import type { VenueSpace } from './venueSpaces';

interface Props {
  form: CreatePodForm;
  venue: CreatePodVenue;
  spaces: readonly VenueSpace[];
  onPick: (label: string) => void;
}

/** The picked venue's total capacity and its bookable spaces as chips — a
 * space's capacity is the pod's No. of spots. Native twin: VenueSpaceCard. */
export default function VenueSpaceCard({ form, venue, spaces, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  // Only the whole-venue pseudo-space carries copy of ours; a named capacity
  // item is the venue partner's own wording and is shown as they typed it.
  const spaceName = (space: VenueSpace) =>
    space.slotSpaceLabel ? space.label : t('mweb.slots.wholeVenue');

  return (
    <Stack spacing={1.5} sx={{ ...SURFACE_SX, p: 2 }}>
      <Typography data-testid="create-pod-venue-capacity" variant="body2" sx={{ fontWeight: 600 }}>
        {venue.venue_type ? `${venue.venue_type} · ` : ''}
        {t('mweb.createPod.totalCapacity', { vars: { count: venue.capacity ?? 0 } })}
      </Typography>
      <Controller
        control={form.control}
        name="venue_space_label"
        render={({ field, fieldState }) => (
          <Box>
            <Typography id="create-pod-space-label" variant="subtitle2" component="div">
              {requiredLabel(t('mweb.createPod.spaceCapacity'), true)}
            </Typography>
            <Stack
              data-testid="venue_space_label"
              role="radiogroup"
              aria-labelledby="create-pod-space-label"
              direction="row"
              useFlexGap
              sx={{ mt: 1, flexWrap: 'wrap', gap: 1 }}
            >
              {spaces.map((space) => {
                const selected = field.value === space.label;
                return (
                  <Chip
                    key={space.label}
                    data-testid={`venue-space-option-${space.label}`}
                    role="radio"
                    aria-checked={selected}
                    label={t('mweb.createPod.spaceOption', { vars: { label: spaceName(space), capacity: space.capacity } })}
                    color={selected ? 'primary' : 'default'}
                    onClick={() => onPick(space.label)}
                    sx={{ minHeight: 44, fontWeight: 600 }}
                  />
                );
              })}
            </Stack>
            <FormHelperText error={!!fieldState.error}>
              {fieldState.error?.message || t('mweb.createPod.spaceHint')}
            </FormHelperText>
          </Box>
        )}
      />
    </Stack>
  );
}
