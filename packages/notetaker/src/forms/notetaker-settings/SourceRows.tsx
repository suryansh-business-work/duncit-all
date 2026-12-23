import type { Control } from 'react-hook-form';
import { Grid, Typography } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import type { NotetakerSettingsFormOutput, NotetakerSettingsFormValues } from './notetaker-settings.types';

interface Props {
  control: Control<NotetakerSettingsFormValues, unknown, NotetakerSettingsFormOutput>;
  sources: NotetakerSettingsFormValues['sources'];
}

/** Each console's own switch and the name its bot joins under. */
export default function SourceRows({ control, sources }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <>
      <Typography variant="subtitle2" component="h3">
        {t('notetaker.tech.settings.consoles')}
      </Typography>
      {sources.map((row, index) => {
        const name = t(`notetaker.console.title.${row.source}`);
        return (
          <Grid key={row.source} container spacing={2} sx={{ alignItems: 'center' }} data-testid={`notetaker-source-${row.source}`}>
            <Grid size={{ xs: 12, sm: 5 }}>
              <RhfSwitch control={control} name={`sources.${index}.enabled`} label={t('notetaker.tech.settings.sourceEnabled', { vars: { name } })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 7 }}>
              <RhfTextField control={control} name={`sources.${index}.bot_name`} required label={t('notetaker.tech.settings.botName', { vars: { name } })} fullWidth />
            </Grid>
          </Grid>
        );
      })}
    </>
  );
}
