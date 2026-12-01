import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { buildAskDuncitGuardTestSchema, type AskDuncitGuardTestFormProps, type AskDuncitGuardTestValues } from './ask-duncit-guard-test.types';

type TestResolver = Resolver<AskDuncitGuardTestValues, unknown, AskDuncitGuardTestValues>;

/** A message to check against the saved rules (RHF + Zod). */
export default function AskDuncitGuardTestForm({ checking, onSubmit }: Readonly<AskDuncitGuardTestFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildAskDuncitGuardTestSchema(t), [t]);
  const { control, handleSubmit } = useForm<AskDuncitGuardTestValues, unknown, AskDuncitGuardTestValues>({
    defaultValues: { text: '' },
    resolver: zodResolver(schema) as unknown as TestResolver,
    mode: 'onSubmit',
  });
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="ask-duncit-guard-test-form" sx={{ gap: 1.5 }}>
      <RhfTextField control={control} name="text" label={t('ai.askDuncit.guard.testLabel')} hint={t('ai.askDuncit.guard.testHint')} multiline minRows={2} maxRows={8} fullWidth />
      <DuncitButton type="submit" variant="outlined" disabled={checking} sx={{ alignSelf: 'flex-start' }}>
        {t('ai.askDuncit.guard.testRun')}
      </DuncitButton>
    </Stack>
  );
}
