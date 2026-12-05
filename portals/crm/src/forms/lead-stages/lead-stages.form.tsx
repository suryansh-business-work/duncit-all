import { useEffect, useMemo, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, AlertTitle, Box, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { crmLeadStagesDefaults, makeCrmLeadStagesSchema, toSaveCrmLeadStagesInput } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { crmStagesNeedingReassign, type CrmSavedStageLike } from '@duncit/utils';
import type { LeadStageDraft } from '../../api/leadStages.gql';
import { draftsFromSaved, draftsFromSuggestion, reassignRows } from './lead-stages.convert';
import type { LeadStagesFormProps, LeadStagesFormValues } from './lead-stages.types';
import ReassignDialog from './fields/ReassignDialog';
import StageList from './fields/StageList';
import StagesActions from './fields/StagesActions';
import SuggestStagesDialog from './fields/SuggestStagesDialog';

type Schema = ReturnType<typeof makeCrmLeadStagesSchema>;

/** Problems with the pipeline as a whole, live as it is edited (the same rules the save applies). */
function listIssuesOf(schema: Schema, stages: LeadStagesFormValues['stages']): string[] {
  const parsed = schema.safeParse({ stages, reassign: [] });
  if (parsed.success) return [];
  const onList = parsed.error.issues.filter((issue) => issue.path.length === 1 && issue.path[0] === 'stages');
  return [...new Set(onList.map((issue) => issue.message))];
}

/**
 * CRM › Leads › Settings › Lead Stages: one lead type's pipeline (React Hook
 * Form + Zod, the rules shared with the server and the Duncit CRM app). Save
 * first asks where the leads of any removed stage go; the AI suggestion only
 * fills the editor, so nothing changes until Save.
 */
export default function LeadStagesForm({ entityType, saved, busy = false, failure = null, onSave, onSuggest }: Readonly<LeadStagesFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeCrmLeadStagesSchema(t), [t]);
  const defaults = useMemo(() => crmLeadStagesDefaults(draftsFromSaved(saved)), [saved]);
  const methods = useForm<LeadStagesFormValues>({ resolver: zodResolver(schema), mode: 'onChange', defaultValues: defaults });
  const { control, handleSubmit, reset, setError, setValue, getValues, formState } = methods;
  const [reassignOpen, setReassignOpen] = useState(false);
  const [removed, setRemoved] = useState<CrmSavedStageLike[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const stages = useWatch({ control, name: 'stages' });
  const listIssues = useMemo(() => listIssuesOf(schema, stages), [schema, stages]);
  const leadCountsById = useMemo(() => new Map(saved.map((stage) => [stage.id, stage.lead_count])), [saved]);
  const savedIds = useMemo(() => new Set(saved.map((stage) => stage.id)), [saved]);

  // A save answers with the new pipeline: start again from it.
  useEffect(() => {
    reset(defaults);
  }, [defaults, reset]);
  useEffect(() => {
    for (const issue of failure?.fieldIssues ?? []) setError(`stages.${issue.index}.${issue.field}`, { type: 'server', message: issue.message });
  }, [failure, setError]);

  const submit = handleSubmit((values) => {
    const needing = crmStagesNeedingReassign(saved, values.stages);
    const reassign = reassignRows(needing, values);
    if (reassign.some((row) => !row.to)) {
      setValue('reassign', reassign);
      setRemoved(needing);
      setReassignOpen(true);
      return;
    }
    setReassignOpen(false);
    // The shared builder types the lead type as a plain string; this form knows it exactly.
    onSave({ ...toSaveCrmLeadStagesInput(entityType, { ...values, reassign }), entity_type: entityType });
  });

  // Keep the picks made so far; an unpicked row would otherwise block every later Save from inside a closed dialog.
  const cancelReassign = () => {
    setValue(
      'reassign',
      getValues('reassign').filter((row) => row.to),
    );
    setReassignOpen(false);
  };

  const applySuggestion = (suggested: readonly LeadStageDraft[]) => {
    reset({ stages: draftsFromSuggestion(suggested), reassign: [] }, { keepDefaultValues: true });
    setAiOpen(false);
    notifySuccess(t('crmFunnel.stages.ai.applied'));
  };

  return (
    <FormProvider {...methods}>
      <Box component="form" noValidate onSubmit={submit} data-testid="lead-stages-form">
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('crmFunnel.stages.intro')}
            </Typography>
            <DuncitButton variant="outlined" startIcon={<AutoAwesomeIcon />} onClick={() => setAiOpen(true)} sx={{ flexShrink: 0 }} data-testid="stages-ai-open">
              {t('crmFunnel.stages.ai.button')}
            </DuncitButton>
          </Stack>
          {failure && failure.messages.length > 0 && (
            <Alert severity="error" data-testid="stages-save-failure">
              <AlertTitle>{t('crmFunnel.stages.saveFailed')}</AlertTitle>
              {failure.messages.map((message) => (
                <div key={message}>{message}</div>
              ))}
            </Alert>
          )}
          <StageList leadCounts={leadCountsById} listIssues={listIssues} />
          <StagesActions dirty={formState.isDirty} busy={busy} onDiscard={() => reset(defaults)} />
        </Stack>
      </Box>
      <ReassignDialog open={reassignOpen} busy={busy} removed={removed} onCancel={cancelReassign} onConfirm={submit} />
      <SuggestStagesDialog open={aiOpen} savedIds={savedIds} onClose={() => setAiOpen(false)} onSuggest={onSuggest} onApply={applySuggestion} />
    </FormProvider>
  );
}
