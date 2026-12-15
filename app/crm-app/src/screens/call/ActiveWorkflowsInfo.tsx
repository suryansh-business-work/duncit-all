import { useEffect } from 'react';
import { logs } from '@duncit/logs';
import { Text } from 'tamagui';

import { CrmAppCallWorkflowsDocument } from '@/graphql/callWorkflows';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';

const ACTIVE = { filter: { is_active: true } };

/**
 * The Dynamic Content the AI is offered on this call, read only (the portal's
 * AI Call dialog line): the active workflows by name. Nothing shows while none
 * is active or when they cannot be read — the call works without them, and
 * the failure is logged.
 */
export function ActiveWorkflowsInfo() {
  const { t } = useTranslation();
  const { data, error } = useGqlQuery(CrmAppCallWorkflowsDocument, ACTIVE);
  useEffect(() => {
    if (error) logs.crmApp.warn('crm-app/ActiveWorkflowsInfo', 'workflowsUnavailable', { error });
  }, [error]);
  const names = (data?.crmCallWorkflows ?? []).map((workflow) => workflow.name);
  if (names.length === 0) return null;
  return (
    <Text color="$muted" fontSize="$2" testID="ai-call-workflows">
      {t('crm.callWorkflow.aiCallUses', { vars: { names: names.join(', ') } })}
    </Text>
  );
}
