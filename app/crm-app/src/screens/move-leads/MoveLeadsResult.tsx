import { Text, XStack, YStack } from 'tamagui';
import { CRM_MOVE_OUTCOME_KEY, CRM_MOVE_OUTCOME_TONE, crmMoveRowDetail } from '@duncit/utils';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { ToneChip } from '@/components/ToneChip';
import type { MoveResult } from '@/features/lead-move/useMoveLeads';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  result: MoveResult;
  /** Opens a moved (or already filed) lead where it lives now. */
  onOpen: (leadId: string) => void;
  onClose: () => void;
}

/** How the last move went: the counts, then each lead with its outcome and a way to open it. */
export function MoveLeadsResult({ result, onOpen, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Card title={t('crm.moveLeads.resultTitle')} testID="move-result">
      <Text role="status" aria-live="polite">
        {t('crm.moveLeads.result', {
          vars: { moved: result.moved, skipped: result.skipped, failed: result.failed },
        })}
      </Text>
      {result.rows.map((row) => {
        const detail = crmMoveRowDetail(row, t);
        const name = row.name || row.lead_id;
        return (
          <YStack
            key={row.lead_id}
            gap="$1"
            paddingVertical="$2"
            borderTopWidth={1}
            borderColor="$borderColor"
            testID={`move-row-${row.lead_id}`}
          >
            <XStack alignItems="center" gap="$2">
              <ToneChip
                label={t(CRM_MOVE_OUTCOME_KEY[row.outcome])}
                tone={CRM_MOVE_OUTCOME_TONE[row.outcome]}
              />
              <Text flex={1} fontWeight="600" numberOfLines={2}>
                {name}
              </Text>
              {row.outcome === 'FAILED' ? null : (
                <DuncitButton
                  label={t('crm.moveLeads.openLead')}
                  accessibilityLabel={`${t('crm.moveLeads.openLead')}: ${name}`}
                  onPress={() => onOpen(row.lead_id)}
                  variant="ghost"
                  size="sm"
                  testID={`move-open-${row.lead_id}`}
                />
              )}
            </XStack>
            {detail ? (
              <Text color="$muted" fontSize="$2">
                {detail}
              </Text>
            ) : null}
          </YStack>
        );
      })}
      <DuncitButton
        label={t('shell.common.close')}
        onPress={onClose}
        variant="outline"
        size="sm"
        testID="move-result-close"
      />
    </Card>
  );
}
