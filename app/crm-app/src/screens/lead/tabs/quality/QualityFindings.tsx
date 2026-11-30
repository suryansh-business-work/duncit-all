import { Text, XStack, YStack } from 'tamagui';
import {
  CRM_FINDING_KIND_KEY,
  CRM_FINDING_SIGNAL_KEY,
  CRM_FINDING_STATUS_KEY,
  CRM_FINDING_STATUS_TONE,
  crmKeyOr,
} from '@duncit/utils';

import { ToneChip } from '@/components/ToneChip';
import { useTranslation } from '@/hooks/useTranslation';
import { LinkText } from '../parts/LinkText';
import type { QualityFinding } from './useLeadQuality';

/**
 * The portal's QualityFindings: what the last deep verification read on the
 * lead's Instagram, signal by signal, with the posts it rests on — supporting
 * evidence for a person; a finding never moves the score by itself.
 */
export function QualityFindings({ findings }: Readonly<{ findings: readonly QualityFinding[] }>) {
  const { t } = useTranslation();
  return (
    <YStack
      backgroundColor="$surface"
      borderRadius="$4"
      borderWidth={1}
      borderColor="$borderColor"
      padding="$4"
      gap="$2"
      testID="lead-quality-findings"
    >
      <Text fontWeight="700" role="heading">
        {t('crm.leadQualityTab.findingsTitle')}
      </Text>
      <Text color="$muted" fontSize="$2">
        {t('crm.leadQualityTab.findingsSubtitle')}
      </Text>
      {findings.length === 0 ? (
        <Text color="$muted">{t('crm.leadQualityTab.findingsEmpty')}</Text>
      ) : (
        findings.map((finding) => (
          <YStack
            key={finding.signal}
            gap="$1"
            paddingTop="$2"
            testID={`lead-quality-finding-${finding.signal}`}
          >
            <XStack gap="$2" flexWrap="wrap" alignItems="center">
              <Text fontWeight="600">
                {t(
                  crmKeyOr(
                    CRM_FINDING_SIGNAL_KEY,
                    finding.signal,
                    'crm.leadQualityTab.signalProfile',
                  ),
                )}
              </Text>
              <ToneChip
                tone={CRM_FINDING_STATUS_TONE[finding.status] ?? 'default'}
                label={t(
                  crmKeyOr(
                    CRM_FINDING_STATUS_KEY,
                    finding.status,
                    'crm.leadQualityTab.findingNotFound',
                  ),
                )}
              />
              <ToneChip
                tone="default"
                label={t(
                  crmKeyOr(CRM_FINDING_KIND_KEY, finding.kind, 'crm.leadQualityTab.kindInference'),
                )}
              />
            </XStack>
            <Text>{finding.summary}</Text>
            {finding.source_urls.map((url) => (
              <LinkText key={url} href={url} />
            ))}
          </YStack>
        ))
      )}
    </YStack>
  );
}
