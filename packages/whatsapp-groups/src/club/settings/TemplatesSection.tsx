import type { Control } from 'react-hook-form';
import { Box, Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { SettingsForm, SettingsFormInput } from './whatsapp-settings.types';

interface Props {
  control: Control<SettingsFormInput, unknown, SettingsForm>;
  /** On the hub's own Templates page, whose title already names it. */
  hub: boolean;
}

/** The words the announcement and the welcome are posted in. */
export default function TemplatesSection({ control, hub }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box>
      {!hub && (
        <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
          {t('directory.clubs.whatsapp.templatesTitle')}
        </Typography>
      )}
      <Stack spacing={2}>
        <RhfTextField control={control} name="announcement_template" label={t('directory.clubs.whatsapp.announcementTemplate')} hint={t('directory.clubs.whatsapp.templateHint')} multiline minRows={6} />
        <RhfTextField control={control} name="welcome_template" label={t('directory.clubs.whatsapp.welcomeTemplate')} multiline minRows={3} />
      </Stack>
    </Box>
  );
}
