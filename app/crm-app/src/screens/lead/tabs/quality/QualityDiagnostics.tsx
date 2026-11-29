import { Text, YStack } from 'tamagui';
import { CRM_DIAGNOSTIC_KEY, crmKeyOr, crmSplitDiagnostics } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

interface Diagnostic {
  code: string;
  message: string;
}

function Block({
  title,
  rows,
  tone,
  testID,
}: Readonly<{
  title: string;
  rows: readonly Diagnostic[];
  tone: '$info' | '$warning';
  testID: string;
}>) {
  const { t } = useTranslation();
  return (
    <YStack
      gap="$1"
      padding="$3"
      borderRadius="$3"
      borderWidth={1}
      borderColor={tone}
      testID={testID}
    >
      <Text fontWeight="700" color={tone}>
        {title}
      </Text>
      {rows.map((row) => (
        <Text key={row.code} fontSize="$2">
          {`${t(crmKeyOr(CRM_DIAGNOSTIC_KEY, row.code, 'crm.leadQualityTab.diagApiRestricted'))} — ${row.message}`}
        </Text>
      ))}
    </YStack>
  );
}

/**
 * The portal's QualityDiagnostics: API trouble (rate limit, expired token,
 * missing permission, Meta outage) apart, saying it is not about the lead,
 * then what the last check noticed about the evidence.
 */
export function QualityDiagnostics({
  diagnostics,
}: Readonly<{ diagnostics: readonly Diagnostic[] }>) {
  const { t } = useTranslation();
  const { api, evidence } = crmSplitDiagnostics(diagnostics);
  if (api.length === 0 && evidence.length === 0) return null;
  return (
    <YStack gap="$2">
      {api.length > 0 ? (
        <Block
          title={t('crm.leadQualityTab.diagApiTitle')}
          rows={api}
          tone="$info"
          testID="lead-quality-diagnostics-api"
        />
      ) : null}
      {evidence.length > 0 ? (
        <Block
          title={t('crm.leadQualityTab.diagEvidenceTitle')}
          rows={evidence}
          tone="$warning"
          testID="lead-quality-diagnostics-evidence"
        />
      ) : null}
    </YStack>
  );
}
