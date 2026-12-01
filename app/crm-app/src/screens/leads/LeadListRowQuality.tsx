import { XStack } from 'tamagui';
import {
  CRM_LEAD_PRIORITY_TONE,
  CRM_LEAD_STATUS_TONE,
  CRM_QUALIFICATION_KEY,
  CRM_VERIFICATION_KEY,
  crmKeyOr,
  crmToneOf,
  type CrmTone,
} from '@duncit/utils';

import { IconButton } from '@/components/mobile/IconButton';
import { ToneChip } from '@/components/ToneChip';
import type { LeadFact } from '@/features/leads-list/cardFacts';
import type { LeadListRow as Row } from '@/features/leads-list/listKinds';
import { useTranslation } from '@/hooks/useTranslation';

/** The score band's colour (success, warning or error), `default` for one this build does not know. */
const SCORE_TONES: ReadonlySet<string> = new Set(['success', 'warning', 'error', 'info']);
const isScoreTone = (tone: string): tone is CrmTone => SCORE_TONES.has(tone);
const scoreTone = (tone: string): CrmTone => (isScoreTone(tone) ? tone : 'default');

/** The score with its band, and whether the lead qualifies. */
function ScoreChips({ row }: Readonly<{ row: Row }>) {
  const { t } = useTranslation();
  if (!row.quality) return <ToneChip label={t('crm.leadQuality.notScored')} tone="default" />;
  return (
    <>
      <ToneChip
        label={`${Math.round(row.quality.score)} · ${row.quality.classification_label}`}
        tone={scoreTone(row.quality.tone)}
        testID={`lead-list-score-${row.id}`}
      />
      <ToneChip
        label={t(
          crmKeyOr(
            CRM_QUALIFICATION_KEY,
            row.quality.qualification,
            'crm.leadQuality.pendingVerification',
          ),
        )}
        tone="default"
      />
    </>
  );
}

interface Props {
  row: Row;
  facts: ReadonlySet<LeadFact>;
  /** Opens the score's breakdown; left out while leads are being selected. */
  onQuality?: (row: Row) => void;
}

/** A card's chips — status, priority, score, qualification, verification — and the score's quick view. */
export function LeadListRowQuality({ row, facts, onQuality }: Readonly<Props>) {
  const { t } = useTranslation();
  const quality = facts.has('quality');
  const verification = facts.has('verification') ? row.quality?.verification : undefined;
  if (!quality && !verification && !facts.has('status') && !facts.has('priority')) return null;
  return (
    <XStack alignItems="center" gap="$2">
      <XStack flex={1} flexWrap="wrap" gap="$1.5">
        {facts.has('status') ? (
          <ToneChip
            label={row.lead_status}
            tone={crmToneOf(CRM_LEAD_STATUS_TONE, row.lead_status)}
          />
        ) : null}
        {facts.has('priority') ? (
          <ToneChip label={row.priority} tone={crmToneOf(CRM_LEAD_PRIORITY_TONE, row.priority)} />
        ) : null}
        {quality ? <ScoreChips row={row} /> : null}
        {verification ? (
          <ToneChip
            label={t(
              crmKeyOr(CRM_VERIFICATION_KEY, verification, 'crm.leadQuality.verificationPending'),
            )}
            tone="default"
            testID={`lead-list-verification-${row.id}`}
          />
        ) : null}
      </XStack>
      {quality && onQuality ? (
        // Pulled into the chips' line, so a full touch target does not stretch the card.
        <XStack marginVertical="$-2">
          <IconButton
            icon={{ name: 'info-outline' }}
            label={t('crm.leadQualityTab.quickView', { vars: { name: row.name } })}
            onPress={() => onQuality(row)}
            testID={`lead-quality-quickview-${row.id}`}
          />
        </XStack>
      ) : null}
    </XStack>
  );
}
