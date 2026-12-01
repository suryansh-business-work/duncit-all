import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import FormGrid, { Cell } from '../../settings/forms/FormGrid';
import { resolverOf, useRuleMessages } from '../../settings/forms/rules';
import { BLANK_REVOKE, revokeSchema, type RevokeForm } from './revoke.types';

interface Props {
  busy: boolean;
  onSubmit: (values: RevokeForm) => void;
  onCancel: () => void;
}

/** The reason an account ends, and what ending it does. */
export default function RevokeFormBody({ busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const messages = useRuleMessages();
  const schema = useMemo(() => revokeSchema(messages), [messages]);
  const { control, handleSubmit } = useForm<RevokeForm, unknown, RevokeForm>({ resolver: resolverOf(schema), defaultValues: BLANK_REVOKE });
  return (
    <FormGrid onSubmit={handleSubmit(onSubmit)} submitLabel={t('simulatorAdmin.vault.revoke')} busy={busy} onCancel={onCancel}>
      <Cell wide>
        <Alert severity="warning">{t('simulatorAdmin.vault.revokeNote')}</Alert>
      </Cell>
      <Cell wide>
        <RhfTextField control={control} name="reason" label={t('simulatorAdmin.vault.reason')} hint={t('simulatorAdmin.vault.reasonHint')} required multiline minRows={2} />
      </Cell>
    </FormGrid>
  );
}
