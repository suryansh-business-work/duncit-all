import { useEffect, useMemo, useState } from 'react';
import { FormProvider, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Stack } from '@mui/material';
import type { ExternalSurveyStatus } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import SurveyLinkField from '../SurveyLinkField';
import BuilderToolbar from './BuilderToolbar';
import PreviewDialog from './PreviewDialog';
import QuestionCanvas from './QuestionCanvas';
import QuestionPalette from './QuestionPalette';
import SettingsPanel from './SettingsPanel';
import ThankYouPanel from './ThankYouPanel';
import { buildSurveySchema } from './external-survey.schema';
import { SURVEY_LIMITS, newQuestion, type ExternalSurveyFormValues } from './external-survey.types';

export interface SavedSurvey {
  status: ExternalSurveyStatus;
  url: string;
}

interface Props {
  initialValues: ExternalSurveyFormValues;
  /** The saved survey this form edits; null while it is new. */
  saved: SavedSurvey | null;
  saving: boolean;
  error: string | null;
  onSave(values: ExternalSurveyFormValues, publish: boolean): Promise<void>;
}

/**
 * The external survey builder: settings and the thank-you screen on the left,
 * the questions in the middle, the elements to drag in on the right — one
 * column each on a phone, in that order.
 */
export default function ExternalSurveyForm({ initialValues, saved, saving, error, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildSurveySchema(t), [t]);
  const form = useForm<ExternalSurveyFormValues>({ defaultValues: initialValues, resolver: zodResolver(schema), mode: 'onTouched' });
  const list = useFieldArray({ control: form.control, name: 'questions' });
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    form.reset(initialValues);
  }, [initialValues, form]);

  const save = (publish: boolean) => form.handleSubmit((values) => onSave(values, publish));
  const add = (type: Parameters<typeof newQuestion>[0]) => {
    if (list.fields.length < SURVEY_LIMITS.questions) list.append(newQuestion(type));
  };

  return (
    <FormProvider {...form}>
      <Stack component="form" noValidate spacing={2} onSubmit={save(false)} data-testid="external-survey-form">
        <BuilderToolbar status={saved?.status ?? null} saving={saving} onPreview={() => setPreviewing(true)} onSave={() => save(false)()} onPublish={() => save(true)()} />
        {saved && <SurveyLinkField url={saved.url} hint={t(`externalSurveys.share.state.${saved.status}`)} />}
        {error && (
          <Alert severity="error" data-testid="external-survey-error">
            {error}
          </Alert>
        )}
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            alignItems: 'start',
            gridTemplateColumns: { xs: '1fr', lg: 'minmax(280px, 1fr) minmax(0, 2fr) minmax(220px, 260px)' },
          }}
        >
          <Stack spacing={2}>
            <SettingsPanel />
            <ThankYouPanel />
          </Stack>
          <QuestionCanvas list={list} />
          <QuestionPalette onAdd={add} />
        </Box>
      </Stack>
      <PreviewDialog open={previewing} onClose={() => setPreviewing(false)} />
    </FormProvider>
  );
}
