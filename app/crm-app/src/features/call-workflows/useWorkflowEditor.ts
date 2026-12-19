import { useEffect, useState } from 'react';
import {
  callWorkflowGraphIssues,
  callWorkflowIssuesFrom,
  newCallWorkflowGraph,
  toSaveCallWorkflowInput,
  type CallWorkflowDetailsValues,
  type CallWorkflowGraphDraft,
  type CallWorkflowIssue,
} from '@duncit/forms/schemas';

import {
  CrmAppCallWorkflowDocument,
  CrmAppSaveCallWorkflowDocument,
} from '@/graphql/callWorkflows';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { ApiError, errorMessage } from '@/utils/errors';
import { NO_GRAPH_ERRORS, groupIssues, type GraphErrors } from './graphOps';

/**
 * One workflow being edited: the saved one read (or a drawing with just its
 * start for a new one), its drawing as it is changed, and Save — the drawing
 * checked first with the shared rules, then the server's own field errors
 * (BAD_USER_INPUT extensions.fields) placed on the step, branch or field they name.
 */
export function useWorkflowEditor(id: string | null, onSaved: () => void) {
  const { t } = useTranslation();
  const saved = useGqlQuery(
    CrmAppCallWorkflowDocument,
    { id: id ?? '' },
    { skip: !id, fallbackError: t('crmApp.common.loadFailed') },
  );
  const workflow = saved.data?.crmCallWorkflow ?? null;
  const [graph, setGraph] = useState<CallWorkflowGraphDraft | null>(
    id ? null : newCallWorkflowGraph(),
  );
  const [errors, setErrors] = useState<GraphErrors>(NO_GRAPH_ERRORS);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!workflow) return;
    setGraph({
      nodes: workflow.graph.nodes.map((node) => ({ ...node, data: { ...node.data } })),
      edges: workflow.graph.edges.map((edge) => ({ ...edge, data: { ...edge.data } })),
    });
  }, [workflow]);

  /** A change clears the problems shown: they named the drawing as it was. */
  const change = (next: CallWorkflowGraphDraft) => {
    setGraph(next);
    setErrors(NO_GRAPH_ERRORS);
  };

  /** Save with the drawing as it is shown (the form only shows once there is one). */
  const save =
    (current: CallWorkflowGraphDraft) =>
    async (values: CallWorkflowDetailsValues): Promise<readonly CallWorkflowIssue[]> => {
      setError(null);
      const local = callWorkflowGraphIssues(current, t);
      if (local.length > 0) {
        setErrors(groupIssues(local, current));
        setError(t('crm.callWorkflow.fixErrors'));
        return [];
      }
      try {
        await gqlRequest(CrmAppSaveCallWorkflowDocument, {
          input: toSaveCallWorkflowInput(values, current, id),
        });
        onSaved();
        return [];
      } catch (error_) {
        const issues = callWorkflowIssuesFrom(
          error_ instanceof ApiError ? error_.extensions : null,
        );
        setErrors(groupIssues(issues, current));
        setError(errorMessage(error_, t('crmApp.common.saveFailed')));
        return issues;
      }
    };

  return { saved, workflow, graph, errors, error, change, save };
}
