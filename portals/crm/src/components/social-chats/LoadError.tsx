import { Alert } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';

interface Props {
  error: unknown;
  onRetry: () => Promise<unknown>;
}

/** What went wrong reading the chats, and a button to read them again. */
export default function LoadError({ error, onRetry }: Readonly<Props>) {
  const { t } = useTranslation();
  const retry = () => fireAndForget(onRetry(), logs.portal.crm, 'SocialChats', 'retry');
  return (
    <Alert
      severity="error"
      data-testid="social-chats-error"
      action={
        <DuncitButton size="small" color="inherit" onClick={retry}>
          {t('socialChats.retry')}
        </DuncitButton>
      }
    >
      {parseApiError(error, t('socialChats.loadFailed'))}
    </Alert>
  );
}
