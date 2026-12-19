import { useState } from 'react';
import { XStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { ActionSheet, type SheetAction } from '@/components/ActionSheet';
import { trackLeadSaved } from '@/features/analytics/crmEvents';
import type { LeadKind } from '@/features/leads/leadKinds';
import { CrmAppLeadStatusDocument, CrmAppSetLeadStatusDocument } from '@/graphql/leadStages';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';
import { StatusChip } from '../parts/Chips';

interface Props {
  kind: LeadKind;
  id: string;
  status: string;
  /** Re-read the lead once its stage has moved. */
  onChanged: () => void;
}

/**
 * The portal's "Change stage" beside the status chip: pick a later stage (a
 * lead only moves forward), confirm, and only the status is saved.
 */
export function LeadStageControl({ kind, id, status, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // '' while nothing is waiting to be confirmed (a stage name is never empty).
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const query = useGqlQuery(
    CrmAppLeadStatusDocument,
    { entity_type: kind, id },
    { skip: !open, fallbackError: t('crm.leadDetail.stagesFailed') },
  );
  const stages = query.data?.crmLeadStatus.stages ?? [];

  const pick = (stage: string) => {
    setError(null);
    setNext(stage);
  };
  const actions: SheetAction[] = stages.map((stage) => ({
    key: stage.name,
    label: stage.name,
    icon: stage.name === status ? 'check' : 'arrow-forward',
    disabled: !stage.allowed || stage.name === status,
    onPress: () => pick(stage.name),
  }));
  if (stages.length === 0) {
    actions.push({
      key: 'state',
      label: query.error ?? t('crm.leadDetail.stagesLoading'),
      icon: query.error ? 'refresh' : 'hourglass-empty',
      disabled: !query.error,
      // The sheet closes on any pick: open it again and read the stages afresh.
      onPress: () => {
        setOpen(true);
        void query.refetch();
      },
    });
  }

  const move = async (stage: string) => {
    setBusy(true);
    setError(null);
    try {
      await gqlRequest(CrmAppSetLeadStatusDocument, { entity_type: kind, id, lead_status: stage });
      trackLeadSaved(kind, id, false, { lead_status: status }, { lead_status: stage });
      haptics.success();
      setNext('');
      onChanged();
    } catch (error_) {
      // The dialog stays open and shows why, so the move can be tried again.
      haptics.error();
      setError(errorMessage(error_, t('crm.leadDetail.moveFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <XStack alignItems="center" gap="$2">
      <StatusChip value={status} />
      <DuncitButton
        label={t('crm.leadDetail.changeStage')}
        onPress={() => setOpen(true)}
        variant="outline"
        testID="lead-stage-change"
      />
      <ActionSheet
        open={open}
        title={t('crm.leadDetail.changeStage')}
        actions={actions}
        onClose={() => setOpen(false)}
        testID="lead-stage-sheet"
      />
      <ConfirmDialog
        open={next !== ''}
        title={t('crm.leadDetail.moveTitle', { vars: { stage: next } })}
        message={t('crm.leadDetail.moveMessage', { vars: { current: status } })}
        confirmLabel={t('crm.leadDetail.moveConfirm')}
        cancelLabel={t('shell.common.cancel')}
        busy={busy}
        error={error}
        onConfirm={() => void move(next)}
        onCancel={() => setNext('')}
        testID="lead-stage-confirm"
      />
    </XStack>
  );
}
