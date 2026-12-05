import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { WaPairingForm, type WaPairingFormValues } from '../../../../forms/wa-pairing';
import { AGENTS_WA_PAIRING_CODE } from '../../queries';

/** Linking with a code: type the phone's number, then enter the code WhatsApp shows on that phone. */
export default function PairingCodePanel({ accountId }: Readonly<{ accountId: string }>) {
  const { t } = useTranslation();
  const [ask, { data, loading }] = useMutation(AGENTS_WA_PAIRING_CODE);
  const [codeError, setCodeError] = useState<string | null>(null);
  const code = data?.waPairingCode;

  const submit = async ({ phone }: WaPairingFormValues) => {
    setCodeError(null);
    try {
      await ask({ variables: { phone, account_id: accountId } });
    } catch (error) {
      setCodeError(parseApiError(error, t('agents.whatsappBots.link.codeFailed')));
    }
  };

  return (
    <Stack spacing={1.5}>
      <WaPairingForm submitting={loading} error={codeError} hasCode={!!code} onSubmit={submit} />
      {code ? (
        <Alert severity="info" icon={false} role="status">
          <Typography variant="body2">{t('crmWaGen.accounts.codeIntro')}</Typography>
          <Typography variant="h4" component="p" sx={{ fontFamily: 'monospace', mt: 1 }} data-testid="agents-wa-pairing-code">
            {code}
          </Typography>
        </Alert>
      ) : null}
    </Stack>
  );
}
