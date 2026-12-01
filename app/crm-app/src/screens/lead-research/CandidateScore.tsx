import { useMemo } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import {
  CRM_QUALITY_STATUS_KEY,
  CRM_QUALITY_STATUS_TONE,
  CRM_VIA_KEY,
  crmCandidateItemNames,
  crmCandidatePoints,
  crmLabelOf,
} from '@duncit/utils';

import { Card } from '@/components/Card';
import { ToneChip } from '@/components/ToneChip';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';
import { LinkText } from '@/screens/lead/tabs/parts/LinkText';
import { QualityGates } from '@/screens/lead/tabs/quality/QualityGates';
import type { Candidate } from './research.types';

interface Props {
  candidate: Candidate;
}

type Criterion = NonNullable<Candidate['result']>['criteria'][number];

/** One criterion: points earned of the maximum, its status, and each item under it. */
function CriterionLine({ criterion }: Readonly<{ criterion: Criterion }>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$1" testID={`candidate-criterion-${criterion.key}`}>
      <XStack alignItems="center" gap="$2">
        <Text flex={1} fontWeight="600">
          {criterion.name}
        </Text>
        <Text>
          {t('crm.leadResearch.points', {
            vars: {
              earned: crmCandidatePoints(criterion.earned),
              max: crmCandidatePoints(criterion.max),
            },
          })}
        </Text>
        <ToneChip
          label={crmLabelOf(t, CRM_QUALITY_STATUS_KEY, criterion.status)}
          tone={CRM_QUALITY_STATUS_TONE[criterion.status] ?? 'default'}
        />
      </XStack>
      {criterion.items.map((item) => (
        <Text key={item.key} color="$muted" fontSize="$2" paddingLeft="$2">
          {t('crm.leadResearch.itemLine', {
            vars: {
              name: item.name,
              earned: crmCandidatePoints(item.earned),
              max: crmCandidatePoints(item.points),
              status: crmLabelOf(t, CRM_QUALITY_STATUS_KEY, item.status),
            },
          })}
        </Text>
      ))}
    </YStack>
  );
}

/** The score criterion by criterion, under the gates it has to pass. */
export function CandidateBreakdown({ candidate }: Readonly<Props>) {
  const { t } = useTranslation();
  const { result } = candidate;
  return (
    <Card title={t('crm.leadResearch.breakdown')} testID="candidate-breakdown">
      {result ? (
        <>
          {result.gates.length > 0 ? <QualityGates gates={result.gates} /> : null}
          {result.criteria.map((criterion) => (
            <CriterionLine key={criterion.key} criterion={criterion} />
          ))}
        </>
      ) : (
        <Text color="$muted">{t('crm.leadQuality.notScored')}</Text>
      )}
    </Card>
  );
}

/**
 * Every recorded piece of evidence: the item it proves, what was found, the
 * public page it was found on, and who recorded it.
 */
export function CandidateEvidence({ candidate }: Readonly<Props>) {
  const { t } = useTranslation();
  const names = useMemo(
    () => crmCandidateItemNames(candidate.result?.criteria),
    [candidate.result],
  );
  return (
    <Card title={t('crm.leadResearch.evidence')} testID="candidate-evidence">
      {candidate.evidence.length === 0 ? (
        <Text color="$muted">{t('crm.leadResearch.noEvidence')}</Text>
      ) : null}
      {candidate.evidence.map((entry) => (
        <YStack
          key={entry.item_key}
          gap="$1"
          paddingLeft="$3"
          borderLeftWidth={2}
          borderColor="$borderColor"
          testID={`candidate-evidence-${entry.item_key}`}
        >
          <Text fontWeight="600">{names.get(entry.item_key) ?? entry.item_key}</Text>
          <XStack flexWrap="wrap" gap="$1.5">
            <ToneChip
              label={crmLabelOf(t, CRM_QUALITY_STATUS_KEY, entry.status)}
              tone={CRM_QUALITY_STATUS_TONE[entry.status] ?? 'default'}
            />
            <ToneChip label={crmLabelOf(t, CRM_VIA_KEY, entry.via)} tone="default" />
          </XStack>
          {entry.evidence ? <Text>{entry.evidence}</Text> : null}
          {entry.source_url ? <LinkText href={entry.source_url} /> : null}
          {entry.notes ? (
            <Text color="$muted" fontSize="$2">
              {entry.notes}
            </Text>
          ) : null}
          <Text color="$muted" fontSize="$2">
            {t('crm.leadResearch.recordedBy', {
              vars: { name: entry.actor.name, date: displayDateTime(entry.decided_at) },
            })}
          </Text>
        </YStack>
      ))}
    </Card>
  );
}

/** What is still unverified, and the automatic checks that could not run. */
export function CandidateGaps({ candidate }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <>
      <Card title={t('crm.leadResearch.missingEvidence')} testID="candidate-missing">
        {candidate.missing_evidence.length === 0 ? (
          <Text color="$muted">{t('crm.leadResearch.nothingMissing')}</Text>
        ) : (
          <XStack flexWrap="wrap" gap="$1.5">
            {candidate.missing_evidence.map((name) => (
              <ToneChip key={name} label={name} tone="default" />
            ))}
          </XStack>
        )}
      </Card>
      {candidate.skipped_checks.length > 0 ? (
        <Card title={t('crm.leadResearch.skippedChecks')} testID="candidate-skipped">
          {candidate.skipped_checks.map((check) => (
            <Text key={check}>{check}</Text>
          ))}
        </Card>
      ) : null}
    </>
  );
}
