import { useMemo } from 'react';
import { Text, YStack } from 'tamagui';
import { CRM_CANDIDATE_STATUS_KEY, crmLabelOf, crmShareOf } from '@duncit/utils';

import { Card } from '@/components/Card';
import { LocalTable } from '@/components/list-controls';
import { StatGrid } from '@/components/StatGrid';
import { useTranslation } from '@/hooks/useTranslation';
import type { Analytics } from './analytics.types';
import { missingFields, percentText, scoreText } from './analyticsFields';
import { InfoRow } from './InfoRow';

type Missing = Analytics['missing_evidence'][number];

/** Research is a lead added from Lead Research; everything else was entered by hand. */
const ORIGINS = [
  { origin: 'RESEARCH', key: 'crm.leadQualityAnalytics.originResearch' },
  { origin: 'MANUAL', key: 'crm.leadQualityAnalytics.originManual' },
] as const;

const searchMissing = (row: Missing) => row.criterion;

/** Researched leads against hand-entered ones: how many, how well they score, and how many qualify. */
function Origins({ origins }: Readonly<{ origins: Analytics['origins'] }>) {
  const { t } = useTranslation();
  return (
    <Card title={t('crm.leadQualityAnalytics.originsTitle')} testID="origins">
      <Text color="$muted" fontSize="$2">
        {t('crm.leadQualityAnalytics.originsHint')}
      </Text>
      {ORIGINS.map(({ origin, key }) => {
        const row = origins.find((o) => o.origin === origin);
        const leads = row?.leads ?? 0;
        const qualified = row?.qualified ?? 0;
        return (
          <YStack key={origin} gap="$2">
            <Text fontWeight="700">{t(key)}</Text>
            <StatGrid
              items={[
                {
                  key: `${origin}-leads`,
                  label: t('crm.leadQualityAnalytics.leads'),
                  value: leads,
                },
                {
                  key: `${origin}-average`,
                  label: t('crm.leadQualityAnalytics.averageScore'),
                  value: scoreText(t, row?.average_score),
                },
                {
                  key: `${origin}-qualified`,
                  label: t('crm.leadQuality.qualified'),
                  value: qualified,
                },
                {
                  key: `${origin}-rate`,
                  label: t('crm.leadQualityAnalytics.qualifiedRate'),
                  value: percentText(t, crmShareOf(qualified, leads)),
                },
              ]}
            />
          </YStack>
        );
      })}
    </Card>
  );
}

/** The Lead Research review queue by status, empty ones too, with each status's average candidate score. */
function ResearchQueue({ queue }: Readonly<{ queue: Analytics['research_queue'] }>) {
  const { t } = useTranslation();
  const statusOf = (key: string) => crmLabelOf(t, CRM_CANDIDATE_STATUS_KEY, key);
  return (
    <Card title={t('crm.leadQualityAnalytics.researchQueue')} testID="research-queue">
      <Text color="$muted" fontSize="$2">
        {t('crm.leadQualityAnalytics.researchQueueHint')}
      </Text>
      {queue.length === 0 ? (
        <Text color="$muted" paddingVertical="$2">
          {t('crm.leadQualityAnalytics.researchQueueEmpty')}
        </Text>
      ) : null}
      {queue.map((row) => (
        <InfoRow
          key={row.key}
          title={statusOf(row.key)}
          details={[
            t('crm.leadQualityAnalytics.queueAverage', {
              vars: { status: statusOf(row.key), score: scoreText(t, row.average_score) },
            }),
          ]}
          value={String(row.count)}
          testID={`research-queue-${row.key}`}
        />
      ))}
    </Card>
  );
}

/** The criteria most often left unverified, and the CRM leads that failed the uniqueness check. */
function EvidenceGaps({ data }: Readonly<{ data: Analytics }>) {
  const { t } = useTranslation();
  const fields = useMemo(() => missingFields(t), [t]);
  const title = t('crm.leadQualityAnalytics.missingTitle');
  return (
    <Card title={t('crm.leadQualityAnalytics.gapsTitle')} testID="evidence-gaps">
      <Text color="$muted" fontSize="$2">
        {t('crm.leadQualityAnalytics.gapsHint')}
      </Text>
      <StatGrid
        items={[
          {
            key: 'duplicate-leads',
            label: t('crm.leadQualityAnalytics.duplicateLeads'),
            value: data.duplicate_leads,
          },
        ]}
      />
      <Text fontWeight="700" role="heading">
        {title}
      </Text>
      <LocalTable
        id="crm-lead-quality-missing-evidence"
        label={title}
        rows={data.missing_evidence}
        fields={fields}
        values={{ entity_type: (row) => t(`crmApp.kind.${row.entity_type}`) }}
        searchOf={searchMissing}
        empty={t('crm.leadQualityAnalytics.noMissing')}
        renderRow={(row) => (
          <InfoRow
            key={`${row.entity_type}:${row.criterion}`}
            title={row.criterion}
            details={[t(`crmApp.kind.${row.entity_type}`)]}
            value={String(row.leads)}
            testID={`missing-evidence-${row.entity_type}:${row.criterion}`}
          />
        )}
        testID="missing-evidence"
      />
    </Card>
  );
}

/** Researched leads against hand-entered ones, the research queue, and the evidence gaps — the portal's last sections. */
export function QualityResearch({ data }: Readonly<{ data: Analytics }>) {
  return (
    <>
      <Origins origins={data.origins} />
      <ResearchQueue queue={data.research_queue} />
      <EvidenceGaps data={data} />
    </>
  );
}
