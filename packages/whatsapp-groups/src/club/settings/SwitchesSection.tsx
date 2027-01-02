import type { Control } from 'react-hook-form';
import { Alert, Box, Card, Divider, Stack } from '@mui/material';
import { RhfSwitch } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { SettingsForm, SettingsFormInput } from './whatsapp-settings.types';

interface Props {
  control: Control<SettingsFormInput, unknown, SettingsForm>;
  /** The hub puts the two switches in their own card, each switch at the row's end. */
  hub: boolean;
}

const SWITCH_AT_END = {
  px: 2,
  py: 1,
  '& .MuiFormControlLabel-root': { flexDirection: 'row-reverse', justifyContent: 'space-between', width: '100%', m: 0 },
} as const;

/** Automation on or paused, and how groups are reached. */
export default function SwitchesSection({ control, hub }: Readonly<Props>) {
  const { t } = useTranslation();
  const enabled = <RhfSwitch control={control} name="enabled" label={t('directory.clubs.whatsapp.enabled')} hint={t('directory.clubs.whatsapp.enabledHint')} />;
  const paused = <RhfSwitch control={control} name="paused" label={t('directory.clubs.whatsapp.paused')} hint={t('directory.clubs.whatsapp.pausedHint')} />;
  return (
    <>
      {hub ? (
        <Card variant="outlined" data-testid="club-wa-switches">
          <Box sx={SWITCH_AT_END}>{enabled}</Box>
          <Divider sx={{ mx: 2 }} />
          <Box sx={SWITCH_AT_END}>{paused}</Box>
        </Card>
      ) : (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          {enabled}
          {paused}
        </Stack>
      )}
      <Alert severity="info">{t('directory.clubs.whatsapp.providerNote')}</Alert>
    </>
  );
}
