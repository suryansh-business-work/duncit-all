import { useQuery } from '@apollo/client/react';
import { WORKFLOWS_TABLE } from '../graphql/operations';
import type { WorkflowRow } from './types';

export interface WorkflowChoice {
  id: string;
  name: string;
}

const ALL = { query: { page: 1, page_size: 100, sort_by: 'name', sort_dir: 'asc' } };

/** The workflows a form offers, by name. One that is chosen already but beyond the list is still named. */
export function useWorkflowChoices(chosen?: WorkflowChoice | null) {
  const { data, loading, error } = useQuery<{ workflowsTable: { rows: WorkflowRow[] } }>(WORKFLOWS_TABLE, { variables: ALL });
  const listed = (data?.workflowsTable.rows ?? []).map(({ id, name }) => ({ id, name }));
  const choices = chosen?.id && !listed.some((row) => row.id === chosen.id) ? [chosen, ...listed] : listed;
  return { choices, loading: loading && !data, error: data ? undefined : error };
}
