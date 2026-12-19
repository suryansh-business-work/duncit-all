import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { firstGraphQLError, parseApiError } from '@duncit/utils';
import {
  callWorkflowGraphIssues,
  callWorkflowIssuesFrom,
  toSaveCallWorkflowInput,
  type CallWorkflowDetailsValues,
  type CallWorkflowIssue,
} from '@duncit/forms/schemas';
import { SAVE_CRM_CALL_WORKFLOW } from '../../../api/callWorkflow.gql';
import type { WorkflowGraph } from './useWorkflowGraph';

const NONE: Readonly<Record<string, string>> = {};

/**
 * Save for the builder. The drawing is checked with the shared rules first, so
 * a mistake is marked on its step or arrow before anything is sent; a refusal
 * from the server (BAD_USER_INPUT with `extensions.fields`) is marked the same
 * way, on the step, arrow or workflow field each path names.
 */
export function useWorkflowSave(graph: WorkflowGraph, id: string | undefined, onSaved: (id: string) => void) {
  const { t } = useTranslation();
  const [save, { loading }] = useMutation(SAVE_CRM_CALL_WORKFLOW);
  const [fieldIssues, setFieldIssues] = useState<Readonly<Record<string, string>>>(NONE);
  const [problems, setProblems] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const mark = (issues: readonly CallWorkflowIssue[]) => {
    const sorted = graph.applyIssues(issues);
    setFieldIssues(sorted.fields);
    setProblems(sorted.graph);
    setError(t('crm.callWorkflow.fixErrors'));
  };

  const submit = async (details: CallWorkflowDetailsValues) => {
    const draft = graph.draft();
    const issues = callWorkflowGraphIssues(draft, t);
    if (issues.length) {
      mark(issues);
      return;
    }
    setError(null);
    try {
      const result = await save({ variables: { input: toSaveCallWorkflowInput(details, draft, id) } });
      graph.applyIssues([]);
      setFieldIssues(NONE);
      setProblems([]);
      notifySuccess(t('crm.callWorkflow.saved'));
      const savedId = result.data?.saveCrmCallWorkflow.id;
      if (savedId) onSaved(savedId);
    } catch (error_) {
      const refused = callWorkflowIssuesFrom(firstGraphQLError(error_)?.extensions);
      if (refused.length) mark(refused);
      else setError(parseApiError(error_));
    }
  };

  return { submit, saving: loading, fieldIssues, problems, error };
}
