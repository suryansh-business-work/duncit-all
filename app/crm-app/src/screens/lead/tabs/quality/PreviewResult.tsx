import { Text, XStack, YStack } from 'tamagui';
import {
  CRM_DIAGNOSTIC_KEY,
  CRM_QUALITY_STATUS_KEY,
  CRM_QUALITY_STATUS_TONE,
  crmFormatDelta,
  crmFormatPoints,
  crmKeyOr,
} from '@duncit/utils';

import { ToneChip } from '@/components/ToneChip';
import { useTranslation } from '@/hooks/useTranslation';
import { LinkText } from '../parts/LinkText';
import type { QualityPreview } from './useLeadQuality';

/** The portal's PreviewResult: the score before and after, each item that would change and why, and what could not run. */
export function PreviewResult({ preview }: Readonly<{ preview: QualityPreview }>) {
  const { t } = useTranslation();
  const status = (value: string) =>
    t(crmKeyOr(CRM_QUALITY_STATUS_KEY, value, 'crm.leadQuality.statusPending'));
  return (
    <YStack gap="$3" testID="lead-quality-preview-result">
      <Text fontSize="$6" fontWeight="700">
        {t('crm.leadQualityTab.previewScore', {
          vars: {
            before: crmFormatPoints(preview.before?.score ?? 0),
            after: crmFormatPoints(preview.after.score),
            delta: crmFormatDelta(preview.score_delta),
          },
        })}
      </Text>
      {preview.changes.length === 0 ? (
        <Text>{t('crm.leadQualityTab.previewNoChanges')}</Text>
      ) : (
        preview.changes.map((change) => (
          <YStack
            key={change.item_key}
            gap="$1"
            testID={`lead-quality-preview-change-${change.item_key}`}
          >
            <XStack gap="$2" flexWrap="wrap" alignItems="center">
              <Text fontWeight="600" flexShrink={1}>
                {t('crm.leadQualityTab.previewChange', {
                  vars: {
                    item: change.name,
                    before: status(change.status_before),
                    after: status(change.status_after),
                  },
                })}
              </Text>
              <ToneChip
                label={crmFormatPoints(change.points)}
                tone={CRM_QUALITY_STATUS_TONE[change.status_after] ?? 'default'}
              />
            </XStack>
            {change.evidence ? (
              <Text color="$muted" fontSize="$2">
                {change.evidence}
              </Text>
            ) : null}
            {change.source_url ? <LinkText href={change.source_url} /> : null}
          </YStack>
        ))
      )}
      {preview.diagnostics.map((d) => (
        <Text key={d.code} color="$info" fontSize="$2">
          {`${t(crmKeyOr(CRM_DIAGNOSTIC_KEY, d.code, 'crm.leadQualityTab.diagApiRestricted'))} — ${d.message}`}
        </Text>
      ))}
      {preview.skipped_checks.map((reason) => (
        <Text key={reason} color="$warning" fontSize="$2">
          {reason}
        </Text>
      ))}
      <Text color="$muted" fontSize="$2">
        {t('crm.leadQualityTab.previewNotSaved')}
      </Text>
    </YStack>
  );
}
