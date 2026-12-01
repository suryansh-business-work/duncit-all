import { Text, XStack, YStack } from 'tamagui';
import { formatDate } from '@duncit/datetime';
import {
  CRM_CANDIDATE_ORIGIN_KEY,
  CRM_CANDIDATE_STATUS_KEY,
  CRM_CANDIDATE_STATUS_TONE,
  CRM_QUALIFICATION_KEY,
  CRM_QUALIFICATION_TONE,
  crmCandidateContacts,
  crmCandidateInstagram,
  crmLabelOf,
} from '@duncit/utils';

import { RowTickBox } from '@/components/list-controls';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { useTranslation } from '@/hooks/useTranslation';
import { QualityRing } from '@/screens/lead/tabs/quality/QualityRing';
import type { CandidateRowData } from './research.types';

interface Props {
  row: CandidateRowData;
  ticked: boolean;
  onTick: () => void;
  onOpen: () => void;
}

/** The line under the name: what it is, where, its Instagram and how it can be reached. */
function RowFacts({ row }: Readonly<{ row: CandidateRowData }>) {
  const { t } = useTranslation();
  const { phone, email, more } = crmCandidateContacts(row);
  const place = [row.area, row.city].filter(Boolean).join(', ');
  const contacts = [
    phone,
    email,
    more > 0 ? t('crm.leadResearch.moreContacts', { count: more }) : null,
  ];
  const lines = [
    [t(`crmApp.kind.${row.lead_type}`), place, crmCandidateInstagram(row)?.label],
    contacts,
    [crmLabelOf(t, CRM_CANDIDATE_ORIGIN_KEY, row.origin), formatDate(row.created_at)],
  ].map((parts) => parts.filter(Boolean).join(' · '));
  return (
    <>
      {lines.map((line) =>
        line ? (
          <Text key={line} color="$muted" fontSize="$2">
            {line}
          </Text>
        ) : null,
      )}
    </>
  );
}

/**
 * One candidate of the review queue, with everything the portal's row shows:
 * score ring and classification, qualification, place, contacts, duplicates,
 * missing evidence, origin, status and when it was found.
 */
export function CandidateRow({ row, ticked, onTick, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack {...SURFACE} padding="$2" gap="$1" testID={`candidate-card-${row.id}`}>
      <RowTickBox
        name={row.name}
        checked={ticked}
        onToggle={onTick}
        testID={`candidate-tick-${row.id}`}
      />
      <YStack
        flex={1}
        gap="$1.5"
        paddingVertical="$1"
        role="button"
        aria-label={t('crm.leadResearch.reviewNamed', { vars: { name: row.name } })}
        onPress={onOpen}
        pressStyle={{ opacity: 0.7 }}
        testID={`candidate-row-${row.id}`}
      >
        <XStack alignItems="center" gap="$2">
          <YStack flex={1}>
            <Text fontWeight="700">{row.name}</Text>
            <Text color="$muted" fontSize="$2">
              {row.classification_label || t('crm.leadQuality.notScored')}
            </Text>
          </YStack>
          <QualityRing
            score={row.score}
            tone={row.tone}
            label={row.classification_label}
            testID={`candidate-ring-${row.id}`}
          />
        </XStack>
        <RowFacts row={row} />
        <XStack flexWrap="wrap" gap="$1.5">
          <ToneChip
            label={crmLabelOf(t, CRM_CANDIDATE_STATUS_KEY, row.status)}
            tone={CRM_CANDIDATE_STATUS_TONE[row.status] ?? 'default'}
          />
          <ToneChip
            label={crmLabelOf(t, CRM_QUALIFICATION_KEY, row.qualification)}
            tone={CRM_QUALIFICATION_TONE[row.qualification] ?? 'default'}
          />
          {row.duplicates.length > 0 ? (
            <ToneChip
              label={t('crm.leadResearch.duplicateMatches', { count: row.duplicates.length })}
              tone="warning"
            />
          ) : null}
          {row.missing_evidence.length > 0 ? (
            <ToneChip
              label={`${t('crm.leadResearch.missingEvidence')}: ${row.missing_evidence.length}`}
              tone="default"
            />
          ) : null}
        </XStack>
      </YStack>
    </XStack>
  );
}
