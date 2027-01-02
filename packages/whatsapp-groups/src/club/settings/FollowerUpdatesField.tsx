import { useWatch, type Control } from 'react-hook-form';
import { Box, Stack, Typography } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import ChipChoiceField from '../hub/ChipChoiceField';
import { FOLLOWER_EVERY_BOUNDS, FOLLOWER_MODES, type SettingsForm, type SettingsFormInput } from './whatsapp-settings.types';

export const FOLLOWER_MODE_LABEL: Readonly<Record<(typeof FOLLOWER_MODES)[number], string>> = {
  OFF: 'directory.clubs.whatsapp.followers.OFF',
  EVERY_JOIN: 'directory.clubs.whatsapp.followers.EVERY_JOIN',
  EVERY_N_JOINS: 'directory.clubs.whatsapp.followers.EVERY_N_JOINS',
};

const EVERY_BOX = { htmlInput: { min: FOLLOWER_EVERY_BOUNDS.min, max: FOLLOWER_EVERY_BOUNDS.max } };

/** When the club's followers hear that someone booked a pod: never, at every booking, or every Nth. */
export default function FollowerUpdatesField({ control, hub = false }: Readonly<{ control: Control<SettingsFormInput, unknown, SettingsForm>; hub?: boolean }>) {
  const { t } = useTranslation();
  const mode = useWatch({ control, name: 'follower_update_mode' });
  const options = FOLLOWER_MODES.map((value) => ({ value, label: t(FOLLOWER_MODE_LABEL[value]) }));
  return (
    <Box>
      {!hub && (
        <Typography variant="subtitle2" component="h3">
          {t('directory.clubs.whatsapp.followers.title')}
        </Typography>
      )}
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
        {t('directory.clubs.whatsapp.followers.hint')}
      </Typography>
      <Stack direction={{ xs: 'column', sm: hub ? 'column' : 'row' }} spacing={2}>
        {hub ? (
          <ChipChoiceField control={control} name="follower_update_mode" label={t('directory.clubs.whatsapp.followers.mode')} options={options} />
        ) : (
          <RhfSelect control={control} name="follower_update_mode" label={t('directory.clubs.whatsapp.followers.mode')} options={options} sx={{ minWidth: 240 }} />
        )}
        {mode === 'EVERY_N_JOINS' && (
          <RhfTextField control={control} name="follower_update_every" type="number" label={t('directory.clubs.whatsapp.followers.every')} slotProps={EVERY_BOX} sx={{ minWidth: 180 }} />
        )}
      </Stack>
    </Box>
  );
}
