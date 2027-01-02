import { useMemo, useState } from 'react';
import { clubWaViewOfErrors, isClubWaFormView, type ClubWaView } from '@duncit/forms/schemas';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { parseApiError } from '@duncit/utils';
import type { GroupChoice } from '../queries';
import HubSettingsRows from '../hub/HubSettingsRows';
import FollowerUpdatesField from './FollowerUpdatesField';
import GroupsSection from './GroupsSection';
import SwitchesSection from './SwitchesSection';
import TemplatesSection from './TemplatesSection';
import TriggersField from './TriggersField';
import { settingsSchema, toSettingsInput, type SettingsForm, type SettingsFormInput } from './whatsapp-settings.types';
import type { WhatsappSettingsFormProps } from './index';

/** The club's WhatsApp automation: on or paused, its groups, what it announces and in which words. */
export default function WhatsappSettingsForm({ initial, choices, busy, onSave, nav, extra }: Readonly<WhatsappSettingsFormProps>) {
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
  const rows = useFieldArray({ control, name: 'destinations' });
  const triggers = useWatch({ control, name: 'triggers' });

  const submit = handleSubmit(
    async (values) => {
      setError(null);
      try {
        await onSave(toSettingsInput(values));
      } catch (failure) {
        setError(parseApiError(failure));
      }
    },
    // On the hub a refused field may sit on another page: open it, so its message is read.
    (errors) => {
      if (!nav) return;
      const target = clubWaViewOfErrors(errors, nav.view);
      if (target !== nav.view) nav.open(target);
    },
  );

  const listError = formState.errors.destinations?.root?.message ?? formState.errors.destinations?.message;

  const hub = nav !== undefined;
  if (nav && !isClubWaFormView(nav.view)) return null;
  // The consoles show every part on one page; the hub shows the part that is open.
  const shows = (part: ClubWaView | null) => !nav || nav.view === part;

  return (
    <Box component="form" noValidate onSubmit={submit} data-testid="club-wa-settings-form">
      <Stack spacing={hub ? 1.5 : 2.5}>
        {shows(null) && <SwitchesSection control={control} hub={hub} />}
        {shows('groups') && <GroupsSection control={control} rows={rows} choices={choices} listError={listError} hub={hub} />}
        {shows('announce') && <TriggersField control={control} triggers={triggers} hub={hub} />}
        {shows('followers') && <FollowerUpdatesField control={control} hub={hub} />}
        {shows('templates') && <TemplatesSection control={control} hub={hub} />}
        {nav && nav.view === null && (
          <>
            <HubSettingsRows control={control} onOpen={nav.open} />
            {extra}
          </>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        <PinnedAction testId="club-wa-settings-bar">
          <Box>
            <DuncitButton type="submit" variant="contained" fullWidth={hub} startIcon={<SaveIcon />} disabled={busy} data-testid="club-wa-settings-save">
              {t('shell.common.save')}
            </DuncitButton>
          </Box>
        </PinnedAction>
      </Stack>
    </Box>
  );
}
