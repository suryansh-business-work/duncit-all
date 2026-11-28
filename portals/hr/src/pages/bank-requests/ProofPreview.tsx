import { Box, Stack, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import type { BankRequestDetail } from './queries';

interface Props {
  detail: BankRequestDetail;
}

/**
 * The cancelled cheque or passbook page the employee uploaded, from a
 * short-lived private link: an image is shown, a PDF opens in a new tab.
 */
export default function ProofPreview({ detail }: Readonly<Props>) {
  const { t } = useTranslation();
  const { proof_url: url, request } = detail;
  return (
    <Stack spacing={1} data-testid="hr-bank-proof">
      <Typography variant="subtitle2" component="h3">
        {t('hrOps.bank.proof.title')}
      </Typography>
      {request.proof_kind === 'IMAGE' ? (
        <Box
          component="img"
          src={url}
          alt={t('hrOps.bank.proof.alt', { vars: { name: request.employee_name } })}
          sx={{ maxWidth: '100%', maxHeight: 360, objectFit: 'contain', borderRadius: 1, border: 1, borderColor: 'divider' }}
        />
      ) : (
        <Box>
          <DuncitButton href={url} target="_blank" rel="noopener noreferrer" endIcon={<OpenInNewIcon />} data-testid="hr-bank-proof-pdf">
            {t('hrOps.bank.proof.openPdf')}
          </DuncitButton>
        </Box>
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('hrOps.bank.proof.expires', { vars: { when: formatDateTime(detail.proof_expires_at) } })}
      </Typography>
    </Stack>
  );
}
