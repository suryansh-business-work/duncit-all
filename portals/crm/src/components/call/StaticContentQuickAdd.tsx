import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Collapse, Paper, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { CREATE_CRM_CALL_PROMPT, type CrmCallPrompt } from '../../api/call.gql';
import { CallPromptForm, type CallPromptFormValues } from '../../forms/call-prompt';

interface Props {
  /** The new prompt (when the server returned it), once saved and the active list has been read again. */
  onCreated: (prompt: Pick<CrmCallPrompt, 'id' | 'is_active'> | undefined) => void;
}

/**
 * "Add Static Content" right inside the AI Call dialog, for when no prompt is
 * active yet: the same form and mutation as AI Call Prompts › Static Content,
 * opened in place so the call can be placed without leaving the lead.
 */
export default function StaticContentQuickAdd({ onCreated }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [create, { loading }] = useMutation<{ createCrmCallPrompt: Pick<CrmCallPrompt, 'id' | 'is_active'> }>(CREATE_CRM_CALL_PROMPT, {
    refetchQueries: ['CrmCallPrompts'],
    awaitRefetchQueries: true,
  });

  const submit = async (values: CallPromptFormValues) => {
    setError(null);
    try {
      const result = await create({ variables: { input: values } });
      setOpen(false);
      onCreated(result.data?.createCrmCallPrompt);
    } catch (error_) {
      setError(parseApiError(error_));
    }
  };

  if (!open) {
    return (
      <DuncitButton size="small" startIcon={<AddIcon />} onClick={() => setOpen(true)} sx={{ alignSelf: 'flex-start' }}>
        {t('crm.callPrompts.add')}
      </DuncitButton>
    );
  }

  return (
    <Collapse in appear>
      <Paper variant="outlined" sx={{ p: 2 }} data-testid="static-content-quick-add">
        <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
          {t('crm.callPrompts.add')}
        </Typography>
        {error && (
          <Alert severity="error" sx={{ mb: 1.5 }}>
            {error}
          </Alert>
        )}
        <CallPromptForm submitting={loading} submitLabel={t('crm.common.add')} onSubmit={submit} onCancel={() => setOpen(false)} />
      </Paper>
    </Collapse>
  );
}
