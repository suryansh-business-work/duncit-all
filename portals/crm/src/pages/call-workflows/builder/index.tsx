import { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate, useParams } from 'react-router';
import { Alert, LinearProgress, Paper, Stack, Tooltip, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { callWorkflowDetailsDefaults, newCallWorkflowGraph, type CallWorkflowDetailsValues } from '@duncit/forms/schemas';
import { CRM_CALL_WORKFLOW, type CallWorkflowDoc } from '../../../api/callWorkflow.gql';
import { CallWorkflowDetailsForm } from '../../../forms/call-workflow-details';
import { useWorkflowGraph } from './useWorkflowGraph';
import { useWorkflowSave } from './useWorkflowSave';
import BuilderWorkspace from './BuilderWorkspace';
import PreviewDialog from './PreviewDialog';

const detailsOf = (workflow: CallWorkflowDoc): CallWorkflowDetailsValues => ({
  name: workflow.name,
  description: workflow.description,
  entry_conditions: workflow.entry_conditions,
  is_active: workflow.is_active,
});

/**
 * AI Call Prompts › Dynamic Content › one workflow: its fields, and its
 * conversation drawn on a React Flow canvas — steps from the palette (dragged,
 * or added with a button), settings and arrows edited in the side panel.
 * `/call-workflows/new` starts a drawing with just its start step.
 */
export default function CallWorkflowBuilderPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const [previewing, setPreviewing] = useState(false);
  const graph = useWorkflowGraph();
  const { load } = graph;
  const { data, loading, error } = useQuery(CRM_CALL_WORKFLOW, { variables: { id: id ?? '' }, skip: isNew, fetchPolicy: 'network-only' });
  const workflow = data?.crmCallWorkflow;
  const saver = useWorkflowSave(graph, id, (savedId) => {
    if (isNew) navigate(`/call-workflows/${savedId}`, { replace: true });
  });

  useEffect(() => {
    if (isNew) load(newCallWorkflowGraph());
    else if (workflow) load(workflow.graph);
  }, [isNew, workflow, load]);

  const back = (
    <DuncitButton startIcon={<ArrowBackIcon />} onClick={() => navigate('/call-workflows')} sx={{ alignSelf: 'flex-start' }}>
      {t('crm.callWorkflow.back')}
    </DuncitButton>
  );

  if (!isNew && loading) return <LinearProgress aria-label={t('crm.callWorkflow.editTitle')} />;
  if (!isNew && !workflow) {
    return (
      <Stack spacing={2}>
        {back}
        <Alert severity="error">{error ? parseApiError(error) : t('crm.callWorkflow.notFound')}</Alert>
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      {back}
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Typography component="h1" variant="h5" sx={{ fontWeight: 800, flexBasis: { xs: '100%', sm: 'auto' } }}>
          {workflow ? `${t('crm.callWorkflow.editTitle')} · ${workflow.name}` : t('crm.callWorkflow.newTitle')}
        </Typography>
        <Tooltip title={workflow ? '' : t('crm.callWorkflow.preview.saveFirst')}>
          <span>
            <DuncitButton variant="outlined" startIcon={<VisibilityIcon />} disabled={!workflow} onClick={() => setPreviewing(true)}>
              {t('crm.callWorkflow.preview.open')}
            </DuncitButton>
          </span>
        </Tooltip>
      </Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('crm.callWorkflow.intro')}
      </Typography>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <CallWorkflowDetailsForm
          key={workflow?.id ?? 'new'}
          defaultValues={workflow ? detailsOf(workflow) : callWorkflowDetailsDefaults}
          fieldIssues={saver.fieldIssues}
          submitting={saver.saving}
          onSubmit={saver.submit}
        />
      </Paper>
      {saver.error && (
        <Alert severity="error" role="alert">
          {saver.error}
          {saver.problems.length > 0 && (
            <ul>
              {saver.problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
        </Alert>
      )}
      <BuilderWorkspace graph={graph} />
      {workflow && <PreviewDialog open={previewing} workflowId={workflow.id} workflowName={workflow.name} onClose={() => setPreviewing(false)} />}
    </Stack>
  );
}
