import type { Control, UseFieldArrayReturn } from 'react-hook-form';
import { Alert, Box, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { GroupChoice } from '../queries';
import DestinationRow from './DestinationRow';
import { BLANK_DESTINATION, type SettingsForm, type SettingsFormInput } from './whatsapp-settings.types';

const MAX_GROUPS = 10;

interface Props {
  control: Control<SettingsFormInput, unknown, SettingsForm>;
  rows: UseFieldArrayReturn<SettingsFormInput, 'destinations'>;
  choices: readonly GroupChoice[];
  /** The one-primary rule, when it is what refused the save. */
  listError?: string;
  /** On the hub's own Groups page, whose title already names it. */
  hub: boolean;
}

/** The club's groups: up to ten, one of them primary, added only once a linked account is in a group. */
export default function GroupsSection({ control, rows, choices, listError, hub }: Readonly<Props>) {
  const { t } = useTranslation();
  const { fields, append, remove } = rows;
  return (
    <Box>
      {!hub && (
        <Typography variant="subtitle2" component="h3">
          {t('directory.clubs.whatsapp.groupsTitle')}
        </Typography>
      )}
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
        {t('directory.clubs.whatsapp.groupsHint')}
      </Typography>
      {choices.length === 0 && <Alert severity="warning">{t('directory.clubs.whatsapp.noGroups')}</Alert>}
      <Stack spacing={2}>
        {fields.map((field, index) => (
          <DestinationRow key={field.id} control={control} index={index} choices={choices} onRemove={remove} hub={hub} />
        ))}
      </Stack>
      {listError && (
        <Alert severity="warning" sx={{ mt: 1 }}>
          {listError}
        </Alert>
      )}
      <DuncitButton variant="outlined" fullWidth={hub} startIcon={<AddIcon />} sx={{ mt: 1.5 }} disabled={choices.length === 0 || fields.length >= MAX_GROUPS} onClick={() => append({ ...BLANK_DESTINATION, primary: fields.length === 0 })}>
        {t('directory.clubs.whatsapp.addGroup')}
      </DuncitButton>
    </Box>
  );
}
