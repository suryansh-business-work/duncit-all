import { useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import type { LeadRow } from '@/features/leads/useLeadSearch';
import { CrmAppCallWorkflowPreviewDocument } from '@/graphql/callWorkflows';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

export type WorkflowPreview = ResultOf<
  typeof CrmAppCallWorkflowPreviewDocument
>['crmCallWorkflowPreview'];

/**
 * A saved workflow read against one real lead: the live data and the exact
 * instructions the AI would get on a call with them. No call is placed.
 */
export function useWorkflowPreview(workflowId: string) {
  const { t } = useTranslation();
  const [lead, setLead] = useState<LeadRow | null>(null);
  const [preview, setPreview] = useState<WorkflowPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (row: LeadRow) => {
    setLead(row);
    setPreview(null);
    setError(null);
    setLoading(true);
    try {
      const { crmCallWorkflowPreview } = await gqlRequest(CrmAppCallWorkflowPreviewDocument, {
        id: workflowId,
        entity_type: row.entity_type,
        lead_id: row.id,
      });
      setPreview(crmCallWorkflowPreview);
    } catch (error_) {
      setError(errorMessage(error_, t('crmApp.common.loadFailed')));
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setLead(null);
    setPreview(null);
    setError(null);
  };

  return { lead, preview, loading, error, run, reset };
}
