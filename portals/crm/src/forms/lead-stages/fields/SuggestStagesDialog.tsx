import { useId, useMemo, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, AlertTitle, Box, Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { FormField } from '@duncit/forms';
import { makeCrmStageGoalSchema } from '@duncit/forms/schemas';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { LeadStageDraft, LeadStageSuggestion } from '../../../api/leadStages.gql';
import SuggestionList from './SuggestionList';

interface Props {
  open: boolean;
  /** Ids of the saved stages, so a suggested stage can say it keeps one. */
  savedIds: ReadonlySet<string>;
  onClose: () => void;
  onSuggest: (goal: string) => Promise<LeadStageSuggestion>;
  /** Puts the suggested stages in the editor; nothing is saved until Save. */
  onApply: (stages: readonly LeadStageDraft[]) => void;
}

/** "Suggest with AI": an optional goal, the AI's stage list with its reason, and Use these stages. */
export default function SuggestStagesDialog({ open, savedIds, onClose, onSuggest, onApply }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const schema = useMemo(() => makeCrmStageGoalSchema(t), [t]);
  const methods = useForm<{ goal: string }>({ resolver: zodResolver(schema), mode: 'onChange', defaultValues: { goal: '' } });
  const [suggestion, setSuggestion] = useState<LeadStageSuggestion | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const ask = methods.handleSubmit(async ({ goal }) => {
    setAsking(true);
    setFailure(null);
    try {
      setSuggestion(await onSuggest(goal.trim()));
    } catch (error) {
      logs.portal.crm.error('LeadStagesSettings', 'SuggestStagesDialog', { error });
      setFailure(parseApiError(error));
    } finally {
      setAsking(false);
    }
  });

  const apply = () => {
    if (suggestion) onApply(suggestion.stages);
  };

  return (
    <Dialog open={open} onClose={asking ? undefined : onClose} aria-labelledby={titleId} fullWidth maxWidth="md" data-testid="stages-ai-dialog">
      <DialogTitle id={titleId}>{t('crmFunnel.stages.ai.title')}</DialogTitle>
      <DialogContent>
        <FormProvider {...methods}>
          <Box component="form" noValidate onSubmit={ask} sx={{ pt: 1 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }}>
              <FormField
                name="goal"
                size="small"
                multiline
                minRows={2}
                label={t('crmFunnel.stages.ai.goal')}
                hint={t('crmFunnel.stages.ai.goalHint')}
                slotProps={{ htmlInput: { 'data-testid': 'stages-ai-goal' } }}
              />
              <DuncitButton type="submit" variant="contained" startIcon={<AutoAwesomeIcon />} loading={asking} sx={{ flexShrink: 0 }} data-testid="stages-ai-suggest">
                {asking ? t('crmFunnel.stages.ai.suggesting') : t('crmFunnel.stages.ai.suggest')}
              </DuncitButton>
            </Stack>
          </Box>
        </FormProvider>
        <Stack spacing={1.5} sx={{ mt: 2 }} aria-live="polite">
          {failure && (
            <Alert severity="error" data-testid="stages-ai-error">
              <AlertTitle>{t('crmFunnel.stages.ai.failed')}</AlertTitle>
              {failure}
            </Alert>
          )}
          {suggestion && <SuggestionList suggestion={suggestion} savedIds={savedIds} />}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={asking}>
          {t('crmFunnel.common.cancel')}
        </DuncitButton>
        <DuncitButton variant="contained" onClick={apply} disabled={!suggestion || asking} data-testid="stages-ai-apply">
          {t('crmFunnel.stages.ai.apply')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
