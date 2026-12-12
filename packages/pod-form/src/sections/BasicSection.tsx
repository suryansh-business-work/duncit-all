import { Chip, MenuItem, Stack, TextField } from '@mui/material';
import PlaceIcon from '@mui/icons-material/PlaceOutlined';
import { clubOptionLabel, clubPlaceLabel } from '@duncit/utils';
import { useFormContext, useWatch } from 'react-hook-form';
import HostSelectField from '../components/HostSelectField';
import HostsField from '../components/HostsField';
import HostLockedNote from '../components/HostLockedNote';
import PodModeToggle from '../components/PodModeToggle';
import RhfTextField from '../components/RhfTextField';
import { usePodFormData } from '../context';
import type { PodFormValues } from '../types';
import { useTranslation } from '../i18n/useTranslation';

/** The pod's title — the one field every mode starts with. */
function TitleField() {
  const { t } = useTranslation();
  const { control } = useFormContext<PodFormValues>();
  return (
    <RhfTextField
      control={control}
      name="pod_title"
      label={t('podForm.basicSection.podTitle')}
      required
      hint="A URL-friendly slug is auto-generated from this title"
      slotProps={{ htmlInput: { 'data-testid': 'pod-form-title' } }}
    />
  );
}

/** Free-text hashtags — the last field of the section in every mode. */
function HashtagsField() {
  const { t } = useTranslation();
  const { register } = useFormContext<PodFormValues>();
  return (
    <TextField
      label={t('podForm.basicSection.hashtagsSpaceOrCommaSeparated')}
      fullWidth
      placeholder="#cricket #weekend"
      {...register('pod_hashtag_text')}
    />
  );
}

export default function BasicSection() {
  const { t } = useTranslation();
  const { config, clubs, locations = [], searchHosts } = usePodFormData();
  const { control, setValue, formState: { errors } } = useFormContext<PodFormValues>();
  const clubId = useWatch({ control, name: 'club_id' });

  // An Auto Pod's author decides the title and the tags only: the club and
  // the hosts are what the partners who enrol bring, the host prices the pod
  // and picks its spots when they assign themselves (a venue's capacity
  // bounds them), and the mode is chosen above the sections by the stepper.
  if (config.autoPod) {
    return (
      <Stack spacing={2}>
        <TitleField />
        <HashtagsField />
      </Stack>
    );
  }

  // Two clubs can share a name; the place tag is what tells them apart.
  const placeOf = (club: { location_id?: string | null; locality?: string | null }) => clubPlaceLabel(club, locations);
  const selectedLabel = (id: unknown) => {
    const club = clubs.find((item) => item.id === id);
    return club ? clubOptionLabel(club.club_name, placeOf(club)) : '';
  };

  const handleClubChange = (value: string) => {
    setValue('club_id', value, { shouldValidate: true });
    setValue('venue_id', '');
    setValue('venue_slot_id', '');
    setValue('location_id', '');
    setValue('zone_name', '');
  };

  return (
    <Stack spacing={2}>
      <TitleField />
      <PodModeToggle />
      <HostLockedNote kind="schedule" />
      <TextField
        select
        label={t('podForm.basicSection.club')}
        value={clubId}
        onChange={(event) => handleClubChange(event.target.value)}
        fullWidth
        required
        error={!!errors.club_id}
        helperText={errors.club_id?.message}
        slotProps={{ select: { renderValue: selectedLabel } }}
      >
        {clubs.map((club) => {
          const place = placeOf(club);
          return (
            <MenuItem key={club.id} value={club.id} sx={{ gap: 1 }} data-testid={`pod-form-club-${club.id}`}>
              {club.club_name}
              {place && (
                <Chip
                  size="small"
                  variant="outlined"
                  icon={<PlaceIcon />}
                  label={place}
                  data-testid={`pod-form-club-${club.id}-place`}
                />
              )}
            </MenuItem>
          );
        })}
      </TextField>
      <HostLockedNote />
      {config.showHosts && searchHosts && <HostsField />}
      {config.showHosts && !searchHosts && <HostSelectField />}
      {config.showHosts && <HostLockedNote />}
      <HashtagsField />
      <HostLockedNote />
    </Stack>
  );
}
