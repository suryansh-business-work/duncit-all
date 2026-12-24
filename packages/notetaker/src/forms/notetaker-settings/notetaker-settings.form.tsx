import { useEffect, useMemo } from 'react';
import { useForm, type FieldErrors, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '../../i18n';
import EngineFields from './EngineFields';
import SourceFields from './SourceFields';
import {
  makeNotetakerSettingsSchema,
  toNotetakerSettingsValues,
  type NotetakerSettingsFormOutput,
  type NotetakerSettingsFormProps,
  type NotetakerSettingsFormValues,
} from './notetaker-settings.types';

const TABS_ID = 'notetaker-settings';
const ENGINE = 'engine';

/**
 * Tech › Notetaker settings, in one form with a tab for the engine and one for each console: the engine's switch,
 * limits and fallbacks, then per console its bot, language, minutes of meeting and who they are sent to.
 * One Save writes them all; a tab that holds a mistake opens on its own.
 */
export default function NotetakerSettingsForm({ settings, submitting, onSubmit }: Readonly<NotetakerSettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeNotetakerSettingsSchema(t), [t]);
  const values = useMemo(() => toNotetakerSettingsValues(settings), [settings]);
  const { control, handleSubmit, reset } = useForm<NotetakerSettingsFormValues, unknown, NotetakerSettingsFormOutput>({
    defaultValues: values,
    resolver: zodResolver(schema) as unknown as Resolver<NotetakerSettingsFormValues, unknown, NotetakerSettingsFormOutput>,
  });
  useEffect(() => reset(values), [values, reset]);
  const items = useMemo<DuncitTabItem<string>[]>(
    () => [{ value: ENGINE, label: t('notetaker.tech.settings.tabEngine') }, ...values.sources.map(({ source }) => ({ value: source, label: t(`notetaker.console.title.${source}`) }))],
    [t, values.sources],
  );
  const tabs = useTabParam<string>({ items, fallback: ENGINE });
  // Every tab stays mounted (just hidden), so a mistake on one is still known to the form; Save opens the first tab that has one.
  const openFirstMistake = (errors: FieldErrors<NotetakerSettingsFormValues>) => {
    const rows = errors.sources;
    const bad = Array.isArray(rows) ? rows.findIndex(Boolean) : -1;
    tabs.onChange(bad >= 0 ? values.sources[bad].source : ENGINE);
  };

  return (
    <Stack component="form" noValidate spacing={2} onSubmit={handleSubmit((input) => onSubmit(input), openFirstMistake)} data-testid="notetaker-settings-form">
      <DuncitTabs {...tabs} idPrefix={TABS_ID} variant="scrollable" allowScrollButtonsMobile searchable={false} />
      <Box {...tabPanelProps(TABS_ID, ENGINE)} hidden={tabs.value !== ENGINE}>
        <EngineFields control={control} />
      </Box>
      {values.sources.map(({ source }, index) => (
        <Box key={source} {...tabPanelProps(TABS_ID, source)} hidden={tabs.value !== source}>
          <SourceFields control={control} index={index} source={source} />
        </Box>
      ))}
      <div>
        <DuncitButton type="submit" variant="contained" loading={submitting} disabled={submitting}>
          {t('notetaker.tech.settings.save')}
        </DuncitButton>
      </div>
    </Stack>
  );
}
