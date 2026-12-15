import { Text, YStack } from 'tamagui';
import {
  CALL_WORKFLOW_NODE_HINT_KEYS,
  CALL_WORKFLOW_NODE_TYPES,
  CALL_WORKFLOW_NODE_TYPE_KEYS,
  type CallWorkflowNodeType,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';

/** A workflow has one start, so a new step is any other type. */
const ADDABLE = CALL_WORKFLOW_NODE_TYPES.filter((type) => type !== 'start');

interface Props {
  /** The step the new one follows; null while the sheet is closed. */
  from: string | null;
  onPick: (type: CallWorkflowNodeType, from: string) => void;
  onClose: () => void;
}

/** "Add next step": pick the new step's type (the portal's palette); it follows the step it was added after. */
export function AddStepSheet({ from, onPick, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TabSheet
      open={from !== null}
      title={t('crmApp.callWorkflow.addNext')}
      onClose={onClose}
      testID="add-step-sheet"
    >
      <YStack gap="$3">
        {from === null
          ? null
          : ADDABLE.map((type) => (
              <YStack key={type} gap="$1">
                <DuncitButton
                  label={t(CALL_WORKFLOW_NODE_TYPE_KEYS[type])}
                  accessibilityLabel={t('crm.callWorkflow.addNode', {
                    vars: { name: t(CALL_WORKFLOW_NODE_TYPE_KEYS[type]) },
                  })}
                  onPress={() => onPick(type, from)}
                  variant="outline"
                  fullWidth
                  testID={`add-step-${type}`}
                />
                <Text color="$muted" fontSize="$2">
                  {t(CALL_WORKFLOW_NODE_HINT_KEYS[type])}
                </Text>
              </YStack>
            ))}
      </YStack>
    </TabSheet>
  );
}
