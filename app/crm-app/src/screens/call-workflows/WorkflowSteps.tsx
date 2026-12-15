import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import type {
  CallWorkflowEdgeDraft,
  CallWorkflowGraphDraft,
  CallWorkflowNodeType,
} from '@duncit/forms/schemas';

import {
  addStep,
  connect,
  removeBranch,
  removeStep,
  updateBranch,
  updateStep,
  type GraphErrors,
} from '@/features/call-workflows/graphOps';
import { useTranslation } from '@/hooks/useTranslation';
import { AddStepSheet } from './AddStepSheet';
import { BranchSheet } from './BranchSheet';
import { StepCard } from './StepCard';
import { StepSheet } from './StepSheet';

interface Props {
  graph: CallWorkflowGraphDraft;
  errors: GraphErrors;
  onChange: (graph: CallWorkflowGraphDraft) => void;
}

/** Which sheet is open: a step's settings, a new step's type, or a branch (new or edited). */
type Open =
  | { kind: 'step'; id: string }
  | { kind: 'add'; from: string }
  | { kind: 'branch'; source: string; edge?: CallWorkflowEdgeDraft }
  | null;

/** Types whose settings must be filled in before the step is usable. */
const NEEDS_SETTINGS = new Set<CallWorkflowNodeType>(['say', 'ask', 'data', 'condition', 'action']);

/**
 * The workflow's steps in order, each a card with its branches — the phone's
 * version of the portal's canvas. Steps and branches are added, changed and
 * removed through sheets; nothing is saved until the workflow is.
 */
export function WorkflowSteps({ graph, errors, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const editing = open?.kind === 'step' ? graph.nodes.find((n) => n.id === open.id) : undefined;

  const add = (type: CallWorkflowNodeType, from: string) => {
    const added = addStep(graph, type, from);
    onChange(added.graph);
    setOpen(NEEDS_SETTINGS.has(type) ? { kind: 'step', id: added.id } : null);
  };

  return (
    <YStack gap="$2" testID="workflow-steps">
      <Text fontWeight="700">{t('crm.callWorkflow.palette')}</Text>
      <Text color="$muted" fontSize="$2">
        {t('crmApp.callWorkflow.stepsHint')}
      </Text>
      {errors.general.map((message) => (
        <Text
          key={message}
          color="$danger"
          fontSize="$2"
          role="alert"
          testID="workflow-graph-error"
        >
          {message}
        </Text>
      ))}
      {graph.nodes.map((step) => (
        <StepCard
          key={step.id}
          step={step}
          graph={graph}
          errors={errors}
          onEdit={() => setOpen({ kind: 'step', id: step.id })}
          onRemove={() => onChange(removeStep(graph, step.id))}
          onAddNext={() => setOpen({ kind: 'add', from: step.id })}
          onConnect={() => setOpen({ kind: 'branch', source: step.id })}
          onEditBranch={(edge) => setOpen({ kind: 'branch', source: step.id, edge })}
          onRemoveBranch={(edge) => onChange(removeBranch(graph, edge.id))}
        />
      ))}
      <StepSheet
        step={editing ?? null}
        onDone={(step, data) => {
          onChange(updateStep(graph, step.id, data));
          close();
        }}
        onClose={close}
      />
      <AddStepSheet from={open?.kind === 'add' ? open.from : null} onPick={add} onClose={close} />
      <BranchSheet
        graph={graph}
        branch={open?.kind === 'branch' ? open : null}
        onDone={({ source, edge }, { target, condition }) => {
          onChange(
            edge
              ? updateBranch(graph, edge.id, target, condition)
              : connect(graph, source, target, condition),
          );
          close();
        }}
        onClose={close}
      />
    </YStack>
  );
}
