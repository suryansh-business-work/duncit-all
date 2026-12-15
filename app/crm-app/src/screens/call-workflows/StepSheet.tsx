import type { CallWorkflowNodeData, CallWorkflowNodeDraft } from '@duncit/forms/schemas';

import { stepTypeLabel } from '@/features/call-workflows/stepCopy';
import {
  WorkflowStepForm,
  callWorkflowNodeData,
  callWorkflowNodeValues,
} from '@/forms/workflow-step';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';

interface Props {
  /** The step being edited; null while the sheet is closed. */
  step: CallWorkflowNodeDraft | null;
  onDone: (step: CallWorkflowNodeDraft, data: CallWorkflowNodeData) => void;
  onClose: () => void;
}

/** One step's settings in a sheet; Apply puts them back into the drawing (saved with the workflow). */
export function StepSheet({ step, onDone, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TabSheet
      open={step !== null}
      title={
        step
          ? t('crm.callWorkflow.panel.nodeTitle', {
              vars: { type: stepTypeLabel(t, step), id: step.id },
            })
          : ''
      }
      onClose={onClose}
      testID="step-sheet"
    >
      {step ? (
        <WorkflowStepForm
          key={step.id}
          values={callWorkflowNodeValues(step.type, step.data)}
          onSubmit={(values) => onDone(step, callWorkflowNodeData(values))}
          onCancel={onClose}
        />
      ) : null}
    </TabSheet>
  );
}
