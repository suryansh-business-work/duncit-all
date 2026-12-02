import { useEffect } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text, XStack, YStack } from 'tamagui';
import {
  CRM_QUALITY_STATUS_KEY,
  CRM_QUALITY_STATUS_TONE,
  crmFormatPoints,
  crmKeyOr,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { trackQualityScoreViewed } from '@/features/analytics/crmEvents';
import { StateView } from '@/components/StateView';
import { ToneChip } from '@/components/ToneChip';
import type { LeadKind } from '@/features/leads/leadKinds';
import type { LeadListRow as Row } from '@/features/leads-list/listKinds';
import { CrmAppLeadQualityQuickViewDocument } from '@/graphql/leadLists';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { QualityRing } from '@/screens/lead/tabs/quality/QualityRing';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';

type Result = NonNullable<
  ResultOf<typeof CrmAppLeadQualityQuickViewDocument>['crmLeadQuality']['result']
>;

/** Each criterion with what it earned of its maximum and its status, then the total. */
function CriteriaList({ result }: Readonly<{ result: Result }>) {
  const { t } = useTranslation();
  const points = (earned: number, max: number) =>
    t('crm.leadQualityTab.earnedOfMax', {
      vars: { earned: crmFormatPoints(earned), max: crmFormatPoints(max) },
    });
  return (
    <YStack role="list" testID="lead-quality-quickview-list">
      {result.criteria.map((criterion) => (
        <XStack
          key={criterion.key}
          role="listitem"
          alignItems="center"
          gap="$2"
          paddingVertical="$1.5"
          testID={`lead-quality-quickview-${criterion.key}`}
        >
          <Text flex={1}>{criterion.name}</Text>
          <Text fontWeight="600">{points(criterion.earned, criterion.max)}</Text>
          <ToneChip
            label={t(
              crmKeyOr(CRM_QUALITY_STATUS_KEY, criterion.status, 'crm.leadQuality.statusPending'),
            )}
            tone={CRM_QUALITY_STATUS_TONE[criterion.status] ?? 'default'}
          />
        </XStack>
      ))}
      <XStack
        role="listitem"
        gap="$2"
        paddingTop="$2"
        marginTop="$1"
        borderTopWidth={1}
        borderColor="$borderColor"
        testID="lead-quality-quickview-total"
      >
        <Text flex={1} fontWeight="700">
          {t('crm.leadQualityTab.total')}
        </Text>
        <Text fontWeight="700">{points(result.score, result.max_score)}</Text>
      </XStack>
    </YStack>
  );
}

/** The breakdown itself, read only when the sheet is open. */
function QuickViewBody({ kind, id }: Readonly<{ kind: LeadKind; id: string }>) {
  const { t } = useTranslation();
  useEffect(() => trackQualityScoreViewed(kind, id, 'quick_view'), [kind, id]);
  const query = useGqlQuery(
    CrmAppLeadQualityQuickViewDocument,
    { entity_type: kind, lead_id: id },
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  if (!query.data) {
    const error = query.error
      ? `${t('crm.leadQualityTab.quickViewFailed')} ${query.error}`
      : query.error;
    return <StateView loading={query.loading} inline error={error} onRetry={query.refetch} />;
  }
  const { result } = query.data.crmLeadQuality;
  if (!result) return <Text color="$muted">{t('crm.leadQuality.notScored')}</Text>;
  return <CriteriaList result={result} />;
}

interface Props {
  kind: LeadKind;
  /** The lead whose score was asked about; closed while null. */
  row: Row | null;
  /** Opens the lead on its Quality Score tab. */
  onOpenFull: (row: Row) => void;
  onClose: () => void;
}

/** A card's quick look at its score — the portal's popover on the Quality Score cell. */
export function LeadQualitySheet({ kind, row, onOpenFull, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!row) return null;
  return (
    <TabSheet
      open
      title={t('crm.leadQualityTab.quickViewTitle')}
      subtitle={row.name}
      onClose={onClose}
      testID="lead-quality-sheet"
    >
      <XStack alignItems="center" gap="$3">
        <QualityRing
          score={row.quality?.score ?? null}
          tone={row.quality?.tone}
          label={row.quality?.classification_label}
        />
        <Text flex={1} fontWeight="700">
          {row.quality?.classification_label ?? t('crm.leadQuality.notScored')}
        </Text>
      </XStack>
      <QuickViewBody kind={kind} id={row.id} />
      <DuncitButton
        label={t('crm.leadQualityTab.openFullBreakdown')}
        onPress={() => {
          onClose();
          onOpenFull(row);
        }}
        variant="outline"
        fullWidth
        testID="lead-quality-open-full"
      />
    </TabSheet>
  );
}
