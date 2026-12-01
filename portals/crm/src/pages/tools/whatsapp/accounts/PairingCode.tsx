import { useMutation } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import type { MutationWaPairingCodeArgs } from '@duncit/gql-types';
import { useTranslation } from '@duncit/shell';
import { WaPairingForm, type WaPairingFormValues } from '@/forms/wa-pairing';
import { useWaAction } from '../../../../components/wa-shared/useWaAction';
import { WA_PAIRING_CODE } from '../../../../components/wa-shared/waAccounts.gql';

/** Linking with a code: type the number, then enter the code WhatsApp gives on the phone. */
export default function PairingCode({ accountId }: Readonly<{ accountId: string }>) {
  const { t } = useTranslation();
  const { run, saving, error } = useWaAction('WaPairingCode');
  const [ask, { data }] = useMutation<{ waPairingCode: string }, MutationWaPairingCodeArgs>(WA_PAIRING_CODE);
  const code = data?.waPairingCode;
  const submit = async ({ phone }: WaPairingFormValues) => {
    await run('pairingCode', () => ask({ variables: { phone, account_id: accountId } }));
  };

  return (
    <Stack spacing={1.5}>
      <WaPairingForm submitting={saving} error={error} hasCode={!!code} onSubmit={submit} />
      {code ? (
        <Alert severity="info" icon={false} role="status">
          <Typography variant="body2">{t('crmWaGen.accounts.codeIntro')}</Typography>
          <Typography variant="h4" component="p" sx={{ fontFamily: 'monospace', letterSpacing: 4, mt: 1 }} data-testid="wa-pairing-code">
            {code}
          </Typography>
        </Alert>
      ) : null}
    </Stack>
  );
}
