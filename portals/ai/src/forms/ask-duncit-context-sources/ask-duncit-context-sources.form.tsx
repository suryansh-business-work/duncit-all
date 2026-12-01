import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, Stack } from '@mui/material';
import Grid from '@mui/material/Grid';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { CONTEXT_SOURCE_KEYS, type ContextSourceKey } from '../../pages/ask-duncit/shared/accessTypes';
import { buildAskDuncitContextSourcesSchema, type AskDuncitContextSourcesFormProps, type AskDuncitContextSourcesValues } from './ask-duncit-context-sources.types';

type SourcesResolver = Resolver<AskDuncitContextSourcesValues, unknown, AskDuncitContextSourcesValues>;
type Translate = ReturnType<typeof useTranslation>['t'];

/** Every key written out once, so the translation gate can see it. In the order the context is kept. */
const sourceCopy = (t: Translate): Record<ContextSourceKey, { label: string; hint: string }> => ({
  custom_blocks: { label: t('ai.askDuncit.context.sources.custom_blocks'), hint: t('ai.askDuncit.context.sources.custom_blocksHint') },
  account_snapshot: { label: t('ai.askDuncit.context.sources.account_snapshot'), hint: t('ai.askDuncit.context.sources.account_snapshotHint') },
  selected_city: { label: t('ai.askDuncit.context.sources.selected_city'), hint: t('ai.askDuncit.context.sources.selected_cityHint') },
  upcoming_bookings: { label: t('ai.askDuncit.context.sources.upcoming_bookings'), hint: t('ai.askDuncit.context.sources.upcoming_bookingsHint') },
  current_page: { label: t('ai.askDuncit.context.sources.current_page'), hint: t('ai.askDuncit.context.sources.current_pageHint') },
  app_guide: { label: t('ai.askDuncit.context.sources.app_guide'), hint: t('ai.askDuncit.context.sources.app_guideHint') },
  faqs: { label: t('ai.askDuncit.context.sources.faqs'), hint: t('ai.askDuncit.context.sources.faqsHint') },
  likely_tools: { label: t('ai.askDuncit.context.sources.likely_tools'), hint: t('ai.askDuncit.context.sources.likely_toolsHint') },
});

/** The sources of the assistant's context and their sizes (RHF + Zod). */
export default function AskDuncitContextSourcesForm({ initialValues, submitting, onSubmit }: Readonly<AskDuncitContextSourcesFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildAskDuncitContextSourcesSchema(t), [t]);
  const copy = useMemo(() => sourceCopy(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<AskDuncitContextSourcesValues, unknown, AskDuncitContextSourcesValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema) as unknown as SourcesResolver,
    mode: 'onChange',
  });
  // Read together: behind an || the validity is only subscribed to after the first
  // change, and Save stayed off until a second one.
  const { isDirty, isValid } = formState;
  useEffect(() => reset(initialValues), [initialValues, reset]);

  return (
    <Card component="form" variant="outlined" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="ask-duncit-context-sources-form">
      <CardContent>
        <Stack sx={{ gap: 2.5 }}>
          <Grid container spacing={2}>
            {CONTEXT_SOURCE_KEYS.map((key) => (
              <Grid key={key} size={{ xs: 12, md: 6 }}>
                <RhfSwitch control={control} name={key} label={copy[key].label} hint={copy[key].hint} />
              </Grid>
            ))}
          </Grid>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <RhfTextField control={control} name="likely_tool_count" type="number" label={t('ai.askDuncit.context.toolCount')} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <RhfTextField control={control} name="knowledge_passages" type="number" label={t('ai.askDuncit.context.passages')} hint={t('ai.askDuncit.context.passagesHint')} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <RhfTextField control={control} name="max_context_chars" type="number" label={t('ai.askDuncit.context.maxChars')} hint={t('ai.askDuncit.context.maxCharsHint')} fullWidth />
            </Grid>
          </Grid>
          <DuncitButton type="submit" variant="contained" disabled={submitting || !isDirty || !isValid} sx={{ alignSelf: 'flex-end' }}>
            {t('ai.askDuncit.save')}
          </DuncitButton>
        </Stack>
      </CardContent>
    </Card>
  );
}
