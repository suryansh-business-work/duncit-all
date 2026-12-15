import type { CallWorkflowEdgeDraft, CallWorkflowGraphDraft } from '@duncit/forms/schemas';

import { branchTargets, branchesOf } from '@/features/call-workflows/graphOps';
import { stepTitle } from '@/features/call-workflows/stepCopy';
import { WorkflowBranchForm, type WorkflowBranchValues } from '@/forms/workflow-branch';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';

/** An arrow from `source`: a new one, or `edge` being changed. */
export interface BranchTarget {
  source: string;
  edge?: CallWorkflowEdgeDraft;
}

interface Props {
  graph: CallWorkflowGraphDraft;
  /** Null while the sheet is closed. */
  branch: BranchTarget | null;
  onDone: (branch: BranchTarget, values: WorkflowBranchValues) => void;
  onClose: () => void;
}

/**
 * "Add arrow" or an arrow's settings: the step it leads to (never its own
 * step, the start, or a step it already leads to) and when the AI takes it —
 * required once its step has more than one arrow out.
 */
export function BranchSheet({ graph, branch, onDone, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const name = (id: string) => {
    const step = graph.nodes.find((node) => node.id === id);
    return step ? stepTitle(t, step) : id;
  };
  const title = branch?.edge
    ? t('crm.callWorkflow.panel.edgeTitle', {
        vars: { from: name(branch.source), to: name(branch.edge.target) },
      })
    : t('crm.callWorkflow.panel.connect');
  return (
    <TabSheet
      open={branch !== null}
      title={title}
      subtitle={branch && !branch.edge ? name(branch.source) : undefined}
      onClose={onClose}
      testID="branch-sheet"
    >
      {branch ? (
        <WorkflowBranchForm
          key={branch.edge?.id ?? `new-${branch.source}`}
          source={branch.source}
          targets={branchTargets(graph, branch.source, branch.edge).map((step) => ({
            value: step.id,
            label: stepTitle(t, step),
          }))}
          values={{
            target: branch.edge?.target ?? '',
            condition: branch.edge?.data?.condition ?? '',
          }}
          needsCondition={branchesOf(graph, branch.source).length > (branch.edge ? 1 : 0)}
          onSubmit={(values) => onDone(branch, values)}
          onCancel={onClose}
        />
      ) : null}
    </TabSheet>
  );
}
