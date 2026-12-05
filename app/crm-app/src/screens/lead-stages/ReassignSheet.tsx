import { useMemo } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { Text, XStack } from 'tamagui';
import type { CrmSavedStageLike } from '@duncit/utils';
import type { CrmLeadStagesValues } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { OptionPicker } from '@/components/OptionPicker';
import type { StageProblem } from '@/features/lead-stages/stageErrors';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { StageProblems } from './StagesNotices';

interface Props {
  open: boolean;
  control: Control<CrmLeadStagesValues>;
  /** Removed stages that still hold leads, in the order of the form's `reassign` list. */
  removed: readonly CrmSavedStageLike[];
  /** The names of the stages in the new list: where their leads can go. */
  targets: readonly string[];
  busy: boolean;
  /** A refused save, shown here too: the sheet covers the list. */
  problems: readonly StageProblem[];
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Before a save removes stages that still hold leads: one "move to" per
 * removed stage, picked from the new list. Each move is saved in the lead's
 * history by the server.
 */
export function ReassignSheet({
  open,
  control,
  removed,
  targets,
  busy,
  problems,
  onConfirm,
  onClose,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const options = useMemo(() => targets.map((name) => ({ value: name, label: name })), [targets]);
  return (
    <TabSheet
      open={open}
      title={t('crmFunnel.stages.reassign.title')}
      busy={busy}
      onClose={onClose}
      testID="stage-reassign"
    >
      <Text color="$muted">{t('crmFunnel.stages.reassign.intro')}</Text>
      {removed.map((stage, index) => (
        <Controller
          key={stage.id}
          control={control}
          name={`reassign.${index}.to`}
          render={({ field, fieldState }) => (
            <OptionPicker
              label={t('crmFunnel.stages.reassign.from', {
                vars: { name: stage.name, count: stage.lead_count },
              })}
              value={field.value}
              options={options}
              onChange={field.onChange}
              placeholder={t('crmFunnel.stages.reassign.to')}
              error={fieldState.error?.message}
              testID={`stage-reassign-${index}`}
            />
          )}
        />
      ))}
      <StageProblems problems={problems} />
      <XStack gap="$2" justifyContent="flex-end">
        <DuncitButton
          label={t('crmFunnel.common.cancel')}
          variant="ghost"
          onPress={onClose}
          disabled={busy}
          testID="stage-reassign-cancel"
        />
        <DuncitButton
          label={t('crmFunnel.stages.reassign.confirm')}
          onPress={onConfirm}
          loading={busy}
          testID="stage-reassign-confirm"
        />
      </XStack>
    </TabSheet>
  );
}
