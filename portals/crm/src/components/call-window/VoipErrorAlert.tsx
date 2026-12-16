import { Alert, Stack } from '@mui/material';
import ReplayIcon from '@mui/icons-material/Replay';
import PhoneAndroidIcon from '@mui/icons-material/PhoneAndroid';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { CRM_VOIP_ERROR_KEYS, crmVoipOffersPhone, type CrmVoipError } from '@duncit/utils';

interface Props {
  error: CrmVoipError;
  /** Sign in to calling again. */
  onRetry?: () => void;
  /** Ring the agent's phone instead; offered only when the failure is on the browser's side. */
  onUsePhone: () => void;
}

/** Why talking from this browser did not work, with Try again and the "My phone" fallback. */
export default function VoipErrorAlert({ error, onRetry, onUsePhone }: Readonly<Props>) {
  const { t } = useTranslation();
  const offerPhone = crmVoipOffersPhone(error);

  return (
    <Alert severity="warning" data-testid="voip-error">
      {t(CRM_VOIP_ERROR_KEYS[error])}
      {(onRetry || offerPhone) && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1, flexWrap: 'wrap' }}>
          {onRetry && (
            <DuncitButton size="small" variant="outlined" startIcon={<ReplayIcon />} onClick={onRetry}>
              {t('crm.call.voip.retry')}
            </DuncitButton>
          )}
          {offerPhone && (
            <DuncitButton size="small" variant="outlined" startIcon={<PhoneAndroidIcon />} onClick={onUsePhone}>
              {t('crm.call.voip.usePhone')}
            </DuncitButton>
          )}
        </Stack>
      )}
    </Alert>
  );
}
