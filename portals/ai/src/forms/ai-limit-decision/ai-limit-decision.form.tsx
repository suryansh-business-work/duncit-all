import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { aiLimitDecisionInitial, buildAiLimitDecisionSchema, toDecisionInput, type AiLimitDecisionFormProps, type AiLimitDecisionValues } from './ai-limit-decision.types';

type DecisionResolver = Resolver<AiLimitDecisionValues, unknown, AiLimitDecisionValues>;

/** Approving or declining a request for more AI usage (RHF + Zod). */
export default function AiLimitDecisionForm({ formId, request, onSubmit }: Readonly<AiLimitDecisionFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildAiLimitDecisionSchema(t), [t]);
  const { control, handleSubmit } = useForm<AiLimitDecisionValues, unknown, AiLimitDecisionValues>({
    defaultValues: aiLimitDecisionInitial(request),
    resolver: zodResolver(schema) as unknown as DecisionResolver,
    mode: 'onTouched',
  });
  const answer = useWatch({ control, name: 'answer' });
  return (
    <Stack component="form" id={formId} noValidate onSubmit={handleSubmit((values) => onSubmit(toDecisionInput(values)))} spacing={1} sx={{ pt: 1 }} data-testid="ai-limit-decision-form">
      <RhfSelect
        control={control}
        name="answer"
        label={t('ai.limits.decision.answer')}
        options={[
          { value: 'APPROVE', label: t('ai.limits.decision.approve') },
          { value: 'DECLINE', label: t('ai.limits.decision.decline') },
        ]}
      />
      {answer === 'APPROVE' && (
        <>
          <RhfTextField control={control} name="amount" label={t('ai.limits.decision.amount')} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
          <RhfSelect
            control={control}
            name="mode"
            label={t('ai.limits.decision.mode')}
            options={[
              { value: 'THIS_PERIOD', label: t('ai.limits.decision.thisPeriod') },
              { value: 'ALWAYS', label: t('ai.limits.decision.always') },
            ]}
          />
        </>
      )}
      <RhfTextField control={control} name="note" label={t('ai.limits.decision.note')} hint={t('ai.limits.decision.noteHint')} multiline minRows={2} />
    </Stack>
  );
}
