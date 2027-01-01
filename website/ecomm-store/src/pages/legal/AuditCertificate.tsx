import { Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';

import type { StoreDarkPatternAudit } from '../../graphql/legal';
import { useStoreT } from '../../i18n';
import { LegalSection } from './LegalSection';

/** The certificate of the store's own yearly dark-pattern audit, while it is current. */
export function AuditCertificate({ audit, name }: Readonly<{ audit: StoreDarkPatternAudit; name: string }>) {
  const { t } = useStoreT();
  const { formatDate } = useDateFormat();
  if (!audit.current) return null;
  return (
    <LegalSection title={t('ecommStore.legal.auditTitle')} testId="legal-audit">
      <Typography>{t('ecommStore.legal.auditBody', { vars: { name, date: formatDate(`${audit.audited_on}T00:00:00`) } })}</Typography>
      <Typography sx={{ fontWeight: 600 }}>{t('ecommStore.legal.auditSignedBy', { vars: { person: audit.certified_by } })}</Typography>
    </LegalSection>
  );
}
