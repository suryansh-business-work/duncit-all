import { useMemo, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import type { GroupChoice } from '../queries';
import DestinationRow from './DestinationRow';
import FollowerUpdatesField from './FollowerUpdatesField';
import TriggersField from './TriggersField';
import { BLANK_DESTINATION, settingsSchema, toSettingsInput, type SettingsForm, type SettingsFormInput } from './whatsapp-settings.types';
import type { WhatsappSettingsFormProps } from './index';

const MAX_GROUPS = 10;

/** The club's WhatsApp automation: on or paused, its groups, what it announces and in which words. */
export default function WhatsappSettingsForm({ initial, choices, busy, onSave }: Readonly<WhatsappSettingsFormProps>) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const schema = useMemo(
    () =>
      settingsSchema({
        pickGroup: t('directory.clubs.whatsapp.rules.pickGroup'),
        interval: t('directory.clubs.whatsapp.rules.interval'),
        tooLong: (max) => t('directory.clubs.whatsapp.rules.tooLong', { vars: { max } }),
        onePrimary: t('directory.clubs.whatsapp.rules.onePrimary'),
        every: t('directory.clubs.whatsapp.rules.every'),
      }),
    [t],
  );
  const { control, handleSubmit, formState } = useForm<SettingsFormInput, unknown, SettingsForm>({ resolver: zodResolver(schema), defaultValues: initial });
  const { fields, append, remove } = useFieldArray({ control, name: 'destinations' });
  const triggers = useWatch({ control, name: 'triggers' });

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      await onSave(toSettingsInput(values));
    } catch (failure) {
      setError(parseApiError(failure));
    }
  });

  const listError = formState.errors.destinations?.root?.message ?? formState.errors.destinations?.message;

  return (
    <Box component="form" noValidate onSubmit={submit} data-testid="club-wa-settings-form">
      <Stack spacing={2.5}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          <RhfSwitch control={control} name="enabled" label={t('directory.clubs.whatsapp.enabled')} hint={t('directory.clubs.whatsapp.enabledHint')} />
          <RhfSwitch control={control} name="paused" label={t('directory.clubs.whatsapp.paused')} hint={t('directory.clubs.whatsapp.pausedHint')} />
        </Stack>
        <Alert severity="info">{t('directory.clubs.whatsapp.providerNote')}</Alert>
        <Box>
          <Typography variant="subtitle2" component="h3">
            {t('directory.clubs.whatsapp.groupsTitle')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
            {t('directory.clubs.whatsapp.groupsHint')}
          </Typography>
          {choices.length === 0 && <Alert severity="warning">{t('directory.clubs.whatsapp.noGroups')}</Alert>}
          <Stack spacing={2}>
            {fields.map((field, index) => (
              <DestinationRow key={field.id} control={control} index={index} choices={choices} onRemove={remove} />
            ))}
          </Stack>
          {listError && (
            <Alert severity="warning" sx={{ mt: 1 }}>
              {listError}
            </Alert>
          )}
          <DuncitButton variant="outlined" startIcon={<AddIcon />} sx={{ mt: 1.5 }} disabled={choices.length === 0 || fields.length >= MAX_GROUPS} onClick={() => append({ ...BLANK_DESTINATION, primary: fields.length === 0 })}>
            {t('directory.clubs.whatsapp.addGroup')}
          </DuncitButton>
        </Box>
        <TriggersField control={control} triggers={triggers} />
        <FollowerUpdatesField control={control} />
        <Box>
          <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
            {t('directory.clubs.whatsapp.templatesTitle')}
          </Typography>
          <Stack spacing={2}>
            <RhfTextField control={control} name="announcement_template" label={t('directory.clubs.whatsapp.announcementTemplate')} hint={t('directory.clubs.whatsapp.templateHint')} multiline minRows={6} />
            <RhfTextField control={control} name="welcome_template" label={t('directory.clubs.whatsapp.welcomeTemplate')} multiline minRows={3} />
          </Stack>
        </Box>
        {error && <Alert severity="error">{error}</Alert>}
        <Box>
          <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} disabled={busy} data-testid="club-wa-settings-save">
            {t('shell.common.save')}
          </DuncitButton>
        </Box>
      </Stack>
    </Box>
  );
}
