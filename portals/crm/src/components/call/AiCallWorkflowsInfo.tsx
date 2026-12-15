import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { ACTIVE_CRM_CALL_WORKFLOW_NAMES } from '../../api/callWorkflow.gql';

/**
 * The active Dynamic Content workflows, read-only: beside the Static Content,
 * the AI is offered each of them on the call and enters the one that matches.
 * Nothing shows while there are none; a failed read says why.
 */
export default function AiCallWorkflowsInfo() {
  const { t } = useTranslation();
  const { data, error } = useQuery(ACTIVE_CRM_CALL_WORKFLOW_NAMES, { variables: { filter: { is_active: true } }, fetchPolicy: 'cache-and-network' });
  const names = (data?.crmCallWorkflows ?? []).map((workflow) => workflow.name);
  if (error) return <Alert severity="warning">{parseApiError(error)}</Alert>;
  if (names.length === 0) return null;
  return (
    <Alert severity="info" role="status" icon={<AccountTreeIcon fontSize="inherit" />} data-testid="ai-call-workflows">
      {t('crm.callWorkflow.aiCallUses', { vars: { names: names.join(', ') } })}
    </Alert>
  );
}
