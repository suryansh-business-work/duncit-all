import { Paper, Typography } from '@mui/material';
import { darkPatternCertificate } from '@duncit/i18n';
import type { PublicLegalInfo } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import { useDateFormat } from '../../utils/dateFormat';

/** The yearly dark-pattern self-audit certificate, while it is current. Native twin: AuditCertificateCard. */
export default function AuditCertificateCard({ company }: Readonly<{ company?: PublicLegalInfo }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const certificate = darkPatternCertificate(t, company, formatDate);
  if (!certificate) return null;

  return (
    <Paper data-testid="grievance-audit" sx={{ ...SURFACE_SX, p: 2 }}>
      <Typography component="h2" sx={{ fontSize: '1rem', fontWeight: 600, mb: 1 }}>
        {certificate.title}
      </Typography>
      <Typography variant="body2">{certificate.body}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.5 }}>
        {certificate.signedBy}
      </Typography>
    </Paper>
  );
}
