import { Alert, type AlertColor } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useGoBack } from '../hooks/useGoBack';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  severity: AlertColor;
  message: string;
  testId: string;
}

/** A detail page with nothing to show. There is no app header over it, so the
 * way back rides on the notice, as on native. */
export default function DetailNotice({
  severity,
  message,
  testId,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const goBack = useGoBack();
  return (
    <Alert
      severity={severity}
      data-testid={testId}
      action={
        <DuncitButton
          size="small"
          color="inherit"
          data-testid={`${testId}-back`}
          onClick={goBack}
        >
          {t('mweb.common.goBack')}
        </DuncitButton>
      }
    >
      {message}
    </Alert>
  );
}
