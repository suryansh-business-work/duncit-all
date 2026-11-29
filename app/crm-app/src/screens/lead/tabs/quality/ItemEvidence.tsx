import { Text, XStack, YStack } from 'tamagui';
import {
  CRM_EVIDENCE_CONFIDENCE_KEY,
  CRM_EVIDENCE_METHOD_KEY,
  CRM_VIA_KEY,
  crmEvidenceFreshness,
  crmKeyOr,
} from '@duncit/utils';

import { ToneChip } from '@/components/ToneChip';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';
import { DetailRow } from '../parts/DetailRow';
import { LinkText } from '../parts/LinkText';
import type { QualityEvidence } from './useLeadQuality';

/**
 * The decision behind one item (the portal's ItemEvidence): what proves it,
 * the source and further posts, notes, how it was reached and how sure it is,
 * whether an automatic finding is still fresh, a disagreeing check, and who
 * decided it how and when.
 */
export function ItemEvidence({ evidence }: Readonly<{ evidence: QualityEvidence | undefined }>) {
  const { t } = useTranslation();
  if (!evidence) {
    return (
      <Text color="$muted" fontSize="$2">
        {t('crm.leadQualityTab.noEvidence')}
      </Text>
    );
  }
  const freshness = crmEvidenceFreshness(evidence.expires_at);
  const extra = (evidence.sources ?? []).filter((url) => url !== evidence.source_url);
  return (
    <YStack
      paddingLeft="$3"
      borderLeftWidth={2}
      borderColor="$borderColor"
      testID="lead-quality-evidence"
    >
      <DetailRow label={t('crm.leadQualityTab.evidence')} value={evidence.evidence} />
      <DetailRow
        label={t('crm.leadQualityTab.source')}
        value={evidence.source_url ? { href: evidence.source_url } : ''}
      />
      {extra.length > 0 ? (
        <DetailRow
          label={t('crm.leadQualityTab.moreSources')}
          value={
            <YStack gap="$1">
              {extra.map((url) => (
                <LinkText key={url} href={url} />
              ))}
            </YStack>
          }
        />
      ) : null}
      {evidence.notes ? (
        <DetailRow label={t('crm.leadQualityTab.notes')} value={evidence.notes} />
      ) : null}
      {evidence.conflict ? (
        <Text color="$warning" fontSize="$2" testID={`lead-quality-conflict-${evidence.item_key}`}>
          {`${t('crm.leadQualityTab.conflict')} — ${evidence.conflict}`}
        </Text>
      ) : null}
      <XStack gap="$2" flexWrap="wrap" alignItems="center">
        {evidence.method && evidence.confidence ? (
          <ToneChip
            tone="default"
            label={t('crm.leadQualityTab.provenance', {
              vars: {
                method: t(
                  crmKeyOr(
                    CRM_EVIDENCE_METHOD_KEY,
                    evidence.method,
                    'crm.leadQualityTab.methodManual',
                  ),
                ),
                confidence: t(
                  crmKeyOr(
                    CRM_EVIDENCE_CONFIDENCE_KEY,
                    evidence.confidence,
                    'crm.leadQualityTab.confidenceLow',
                  ),
                ),
              },
            })}
          />
        ) : null}
        {freshness && evidence.expires_at ? (
          <ToneChip
            tone={freshness === 'STALE' ? 'warning' : 'default'}
            label={t(
              freshness === 'STALE'
                ? 'crm.leadQualityTab.evidenceStale'
                : 'crm.leadQualityTab.evidenceFresh',
              {
                vars: { date: displayDateTime(evidence.expires_at) },
              },
            )}
            testID={`lead-quality-freshness-${evidence.item_key}`}
          />
        ) : null}
      </XStack>
      {evidence.source_published_at ? (
        <Text color="$muted" fontSize="$2">
          {t('crm.leadQualityTab.sourcePosted', {
            vars: { date: displayDateTime(evidence.source_published_at) },
          })}
        </Text>
      ) : null}
      <Text color="$muted" fontSize="$2">
        {t('crm.leadQualityTab.decidedBy', {
          vars: {
            via: t(crmKeyOr(CRM_VIA_KEY, evidence.via, 'crm.leadQuality.viaManual')),
            name: evidence.actor.name,
            date: displayDateTime(evidence.decided_at),
          },
        })}
      </Text>
    </YStack>
  );
}
