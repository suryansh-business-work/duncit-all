import { useEffect, useMemo, useState } from 'react';
import { Text, YStack } from 'tamagui';
import { crmEvidenceByKey, crmItemNamesOf } from '@duncit/utils';

import { StateView } from '@/components/StateView';
import { trackQualityScoreViewed } from '@/features/analytics/crmEvents';
import type { LeadTabProps } from './parts/tabTypes';
import { EvidenceSheet } from './quality/EvidenceSheet';
import { PreviewSheet } from './quality/PreviewSheet';
import { QualityBreakdown } from './quality/QualityBreakdown';
import { QualityFindings } from './quality/QualityFindings';
import { QualityHistory } from './quality/QualityHistory';
import { QualitySummary } from './quality/QualitySummary';
import { useLeadQuality, type QualityItem } from './quality/useLeadQuality';

/**
 * The portal's Quality Score tab, for every kind: the summary with
 * Recalculate, Reverify, Deep verification and Preview changes, the
 * criterion-wise breakdown with each item's evidence and Record evidence,
 * the Instagram findings and the history.
 */
export function LeadQualityTab({ kind, id }: Readonly<LeadTabProps>) {
  const quality = useLeadQuality(kind, id);
  const { details, query } = quality;
  const [editing, setEditing] = useState<QualityItem | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const evidence = useMemo(() => crmEvidenceByKey(details?.evidence ?? []), [details]);
  const itemNames = useMemo(() => crmItemNamesOf(details?.result), [details]);
  useEffect(() => trackQualityScoreViewed(kind, id, 'tab'), [kind, id]);

  if (!details) {
    return <StateView loading={query.loading} error={query.error} onRetry={query.refetch} />;
  }
  return (
    <YStack gap="$3" testID="lead-quality-tab">
      {quality.notice ? (
        <Text
          color="$success"
          fontWeight="600"
          aria-live="polite"
          role="status"
          testID="lead-quality-notice"
        >
          {quality.notice}
        </Text>
      ) : null}
      <QualitySummary details={details} actions={quality} onPreview={() => setPreviewing(true)} />
      {details.result ? (
        <QualityBreakdown result={details.result} evidence={evidence} onRecord={setEditing} />
      ) : null}
      <QualityFindings findings={details.findings ?? []} />
      <QualityHistory kind={kind} id={id} itemNames={itemNames} version={quality.historyVersion} />
      {editing ? (
        <EvidenceSheet
          key={editing.key}
          item={editing}
          evidence={evidence.get(editing.key)}
          actions={quality}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {previewing ? <PreviewSheet actions={quality} onClose={() => setPreviewing(false)} /> : null}
    </YStack>
  );
}
