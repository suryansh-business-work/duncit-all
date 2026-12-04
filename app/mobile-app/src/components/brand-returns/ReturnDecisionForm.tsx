import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import {
  DECISION_NOTE_MAX,
  makeReturnDecisionSchema,
  returnDecisionDefaults,
  type ReturnDecision,
  type ReturnDecisionValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  decision: ReturnDecision;
  busy: boolean;
  onSubmit: (values: ReturnDecisionValues) => void;
  onCancel: () => void;
}

/**
 * The note that goes with approving or rejecting a return — required to
 * reject (the buyer reads it), optional to approve. React Hook Form + the
 * shared Zod rule; RN twin of the Partner app's ReturnDecisionForm.
 */
export function ReturnDecisionForm({ decision, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeReturnDecisionSchema(t, decision), [t, decision]);
  const { control, handleSubmit } = useForm<ReturnDecisionValues, unknown, ReturnDecisionValues>({
    defaultValues: returnDecisionDefaults,
    resolver: formResolver<ReturnDecisionValues>(schema),
    mode: 'onTouched',
  });
  const reject = decision === 'reject';

  return (
    <YStack gap={12} testID={`return-decision-${decision}`}>
      <FormTextField
        control={control}
        name="note"
        label={t(reject ? 'partners.returns.rejectNoteLabel' : 'partners.returns.approveNoteLabel')}
        hint={t(reject ? 'partners.returns.rejectNoteHint' : 'partners.returns.approveNoteHint')}
        required={reject}
        multiline
        numberOfLines={3}
        maxLength={DECISION_NOTE_MAX}
      />
      <XStack gap={12}>
        <YStack flex={1}>
          <DuncitButton
            label={t('shell.common.cancel')}
            variant="outline"
            fullWidth
            disabled={busy}
            testID="return-decision-cancel"
            onPress={onCancel}
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            label={t(reject ? 'partners.returns.reject' : 'partners.returns.approve')}
            tone={reject ? 'danger' : 'primary'}
            fullWidth
            loading={busy}
            testID="return-decision-submit"
            onPress={handleSubmit(onSubmit)}
          />
        </YStack>
      </XStack>
    </YStack>
  );
}
