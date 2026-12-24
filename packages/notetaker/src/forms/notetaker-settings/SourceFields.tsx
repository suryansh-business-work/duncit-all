import type { Control } from 'react-hook-form';
import { Grid, Stack, Typography } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import DeliveryRules from './DeliveryRules';
import {
  NOTETAKER_LANGUAGES,
  NOTETAKER_MOM_SECTIONS,
  NOTETAKER_NOTES_LANGUAGES,
  type NotetakerSettingsFormOutput,
  type NotetakerSettingsFormValues,
} from './notetaker-settings.types';

interface Props {
  control: Control<NotetakerSettingsFormValues, unknown, NotetakerSettingsFormOutput>;
  index: number;
  source: NotetakerSettingsFormValues['sources'][number]['source'];
}

/** One console's tab: its switch and bot, the language it is spoken and written in, the minutes of meeting, and who they are sent to. */
export default function SourceFields({ control, index, source }: Readonly<Props>) {
  const { t } = useTranslation();
  const name = t(`notetaker.console.title.${source}`);
  const base = `sources.${index}` as const;
  const languages = [{ value: '', label: t('notetaker.language.default') }, ...NOTETAKER_LANGUAGES.map((value) => ({ value, label: t(`notetaker.language.${value}`) }))];
  const notesLanguages = NOTETAKER_NOTES_LANGUAGES.map((value) => ({ value, label: t(`notetaker.notesLanguage.${value}`) }));
  const sections = NOTETAKER_MOM_SECTIONS.map((value) => ({ value, label: t(`notetaker.mom.section.${value}`) }));
  return (
    <Stack spacing={2} data-testid={`notetaker-source-${source}`}>
      <Grid container spacing={2} sx={{ alignItems: 'flex-start' }}>
        <Grid size={{ xs: 12, md: 5 }}>
          <RhfSwitch
            control={control}
            name={`${base}.enabled`}
            label={t('notetaker.tech.settings.sourceEnabled', { vars: { name } })}
            hint={t('notetaker.tech.settings.sourceEnabledHint', { vars: { name } })}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 7 }}>
          <RhfTextField
            control={control}
            name={`${base}.bot_name`}
            required
            fullWidth
            label={t('notetaker.tech.settings.botName', { vars: { name } })}
            hint={t('notetaker.tech.settings.botNameHint')}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <RhfSelect control={control} name={`${base}.language`} options={languages} label={t('notetaker.tech.settings.language')} hint={t('notetaker.tech.settings.languageHint')} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <RhfSelect
            control={control}
            name={`${base}.notes_language`}
            options={notesLanguages}
            label={t('notetaker.tech.settings.notesLanguage')}
            hint={t('notetaker.tech.settings.notesLanguageHint')}
          />
        </Grid>
      </Grid>
      <RhfTextField
        control={control}
        name={`${base}.consent_message`}
        multiline
        minRows={2}
        fullWidth
        label={t('notetaker.tech.settings.consentOverride', { vars: { name } })}
        hint={t('notetaker.tech.settings.consentOverrideHint')}
      />
      <Typography variant="subtitle2" component="h3">
        {t('notetaker.tech.settings.momTitle')}
      </Typography>
      <RhfSelect
        multiple
        control={control}
        name={`${base}.mom_sections`}
        options={sections}
        label={t('notetaker.tech.settings.momSections')}
        hint={t('notetaker.tech.settings.momSectionsHint')}
      />
      <DeliveryRules control={control} index={index} />
    </Stack>
  );
}
