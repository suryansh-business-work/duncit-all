import { darkPatternCertificate } from '@duncit/i18n';
import { spacing } from '@duncit/auth-tokens';
import type { PublicLegalInfo } from '@duncit/utils';
import { Text } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

/** The yearly dark-pattern self-audit certificate, while it is current. Web twin: AuditCertificateCard. */
export function AuditCertificateCard({ company }: Readonly<{ company?: PublicLegalInfo }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const certificate = darkPatternCertificate(t, company, formatDate);
  if (!certificate) return null;

  return (
    <SurfaceCard testID="grievance-audit" gap={spacing.xs}>
      <Text fontSize={16} fontWeight="600" color="$color">
        {certificate.title}
      </Text>
      <Text fontSize={13} color="$color">
        {certificate.body}
      </Text>
      <Text fontSize={13} fontWeight="600" color="$color">
        {certificate.signedBy}
      </Text>
    </SurfaceCard>
  );
}
