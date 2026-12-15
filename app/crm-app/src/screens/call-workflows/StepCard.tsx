import { Text, XStack, YStack } from 'tamagui';
import type {
  CallWorkflowEdgeDraft,
  CallWorkflowGraphDraft,
  CallWorkflowNodeDraft,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { IconAction } from '@/components/settings-editors/IconAction';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import type { GraphErrors } from '@/features/call-workflows/graphOps';
import { stepSummary, stepTitle, stepTypeLabel } from '@/features/call-workflows/stepCopy';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  step: CallWorkflowNodeDraft;
  graph: CallWorkflowGraphDraft;
  errors: GraphErrors;
  onEdit: () => void;
  onRemove: () => void;
  onAddNext: () => void;
  onConnect: () => void;
  onEditBranch: (edge: CallWorkflowEdgeDraft) => void;
  onRemoveBranch: (edge: CallWorkflowEdgeDraft) => void;
}

function Problems({ list, testID }: Readonly<{ list?: string[]; testID: string }>) {
  if (!list?.length) return null;
  return (
    <YStack role="alert" testID={testID}>
      {list.map((message) => (
        <Text key={message} color="$danger" fontSize="$2">
          {message}
        </Text>
      ))}
    </YStack>
  );
}

/**
 * One step of the workflow as a card (the phone's stand-in for a node on the
 * portal's canvas): its type and what it does, its problems, and each branch
 * out of it with the step it leads to and when the AI takes it.
 */
export function StepCard({ step, graph, errors, ...on }: Readonly<Props>) {
  const { t } = useTranslation();
  const title = stepTitle(t, step);
  const summary = stepSummary(t, step);
  const branches = graph.edges.filter((edge) => edge.source === step.id);
  const isEnd = step.type === 'end';
  const named = (key: string) => t(key, { vars: { name: title } });
  return (
    <YStack {...SURFACE} padding="$3" gap="$2" testID={`step-${step.id}`}>
      <XStack alignItems="center" gap="$2">
        <ToneChip
          label={stepTypeLabel(t, step)}
          tone={step.type === 'start' ? 'info' : 'default'}
        />
        <Text
          flex={1}
          fontWeight="700"
          numberOfLines={1}
          role="button"
          aria-label={named('crm.common.editNamed')}
          onPress={on.onEdit}
          testID={`step-edit-${step.id}`}
        >
          {title}
        </Text>
        <IconAction
          icon="edit"
          label={named('crm.common.editNamed')}
          onPress={on.onEdit}
          testID={`step-edit-icon-${step.id}`}
        />
        {step.type === 'start' ? null : (
          <IconAction
            icon="delete"
            label={named('crmApp.callWorkflow.removeStep')}
            onPress={on.onRemove}
            danger
            testID={`step-remove-${step.id}`}
          />
        )}
      </XStack>
      {summary ? (
        <Text color="$muted" fontSize="$2" numberOfLines={3}>
          {summary}
        </Text>
      ) : null}
      <Problems list={errors.steps[step.id]} testID={`step-errors-${step.id}`} />
      {branches.map((edge) => {
        const target = graph.nodes.find((node) => node.id === edge.target);
        const to = target ? stepTitle(t, target) : edge.target;
        return (
          <YStack key={edge.id} gap="$1" paddingLeft="$3" testID={`branch-${edge.id}`}>
            <XStack alignItems="center" gap="$2">
              <Text flex={1} fontSize="$2">
                {t('crmApp.callWorkflow.leadsTo', { vars: { name: to } })}
                {edge.data?.condition ? ` · ${edge.data.condition}` : ''}
              </Text>
              <IconAction
                icon="edit"
                label={t('crm.callWorkflow.panel.editArrow', { vars: { name: to } })}
                onPress={() => on.onEditBranch(edge)}
                testID={`branch-edit-${edge.id}`}
              />
              <IconAction
                icon="delete"
                label={t('crmApp.callWorkflow.removeArrow', { vars: { name: to } })}
                onPress={() => on.onRemoveBranch(edge)}
                danger
                testID={`branch-remove-${edge.id}`}
              />
            </XStack>
            <Problems list={errors.branches[edge.id]} testID={`branch-errors-${edge.id}`} />
          </YStack>
        );
      })}
      {isEnd ? null : (
        <XStack gap="$2" flexWrap="wrap">
          <DuncitButton
            label={t('crmApp.callWorkflow.addNext')}
            onPress={on.onAddNext}
            variant="soft"
            size="sm"
            testID={`step-add-next-${step.id}`}
          />
          <DuncitButton
            label={t('crm.callWorkflow.panel.connect')}
            onPress={on.onConnect}
            variant="outline"
            size="sm"
            testID={`step-connect-${step.id}`}
          />
        </XStack>
      )}
    </YStack>
  );
}
