import { Alert, Checkbox, FormControlLabel, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';

interface Props {
  name: string;
  eligible: number;
  agreed: boolean;
  /** True when the number's health says to stop sending. */
  stopped: boolean;
  error: string | null;
  onAgree: (agreed: boolean) => void;
}

/** Step 3: what is about to happen, and the person's own word that it is fine. */
export default function ConfirmStep({ name, eligible, agreed, stopped, error, onAgree }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <Typography variant="body1">{t('crmWaLeads.send.confirmBody', { count: eligible, vars: { name } })}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('crmWaLeads.send.confirmHint')}
      </Typography>
      {stopped && <Alert severity="error">{t('crmWaLeads.send.stopped')}</Alert>}
      <FormControlLabel
        control={<Checkbox checked={agreed} onChange={(event) => onAgree(event.target.checked)} />}
        label={t('crmWaLeads.send.agree')}
      />
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}
