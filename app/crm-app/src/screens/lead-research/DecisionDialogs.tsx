import { useState } from 'react';
import { Text, TextArea, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { CRM_DECISION_NOTE_MAX } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Toggle } from '@/components/Toggle';
import { useTranslation } from '@/hooks/useTranslation';
import type { CandidateActions } from './useCandidateActions';

const SCOPE = 'crm-app/DecisionDialogs';

interface Props {
  actions: CandidateActions;
}

/** Add to CRM: only qualified non-duplicates go in unless the person allows the rest. */
function ApproveDialog({ actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const [allowUnqualified, setAllowUnqualified] = useState(false);
  const count = actions.pending?.ids.length ?? 0;
  return (
    <ConfirmDialog
      open
      title={t('crm.leadResearch.approveTitle', { count })}
      message={t('crm.leadResearch.approveBody')}
      confirmLabel={t('crm.leadResearch.addToCrm')}
      cancelLabel={t('shell.common.cancel')}
      busy={actions.busy}
      error={actions.error}
      onConfirm={() =>
        fireAndForget(actions.approve(allowUnqualified), logs.crmApp, SCOPE, 'approve')
      }
      onCancel={actions.close}
      testID="approve-dialog"
    >
      <XStack alignItems="center" gap="$3">
        <Toggle
          checked={allowUnqualified}
          onChange={setAllowUnqualified}
          label={t('crm.leadResearch.allowUnqualified')}
          disabled={actions.busy}
          testID="allow-unqualified"
        />
        <YStack flex={1}>
          <Text fontWeight="600">{t('crm.leadResearch.allowUnqualified')}</Text>
          <Text color="$muted" fontSize="$2">
            {t('crm.leadResearch.allowUnqualifiedHint')}
          </Text>
        </YStack>
      </XStack>
    </ConfirmDialog>
  );
}

/** Reject: dismissed from the queue, with an optional note on why. */
function RejectDialog({ actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');
  const count = actions.pending?.ids.length ?? 0;
  return (
    <ConfirmDialog
      open
      title={t('crm.leadResearch.rejectTitle', { count })}
      message={t('crm.leadResearch.rejectBody')}
      confirmLabel={t('crm.leadResearch.reject')}
      cancelLabel={t('shell.common.cancel')}
      danger
      busy={actions.busy}
      error={actions.error}
      onConfirm={() => fireAndForget(actions.reject(note), logs.crmApp, SCOPE, 'reject')}
      onCancel={actions.close}
      testID="reject-dialog"
    >
      <TextArea
        value={note}
        onChangeText={setNote}
        maxLength={CRM_DECISION_NOTE_MAX}
        placeholder={t('crm.leadResearch.rejectNote')}
        aria-label={t('crm.leadResearch.rejectNote')}
        placeholderTextColor="$muted"
        borderColor="$inputBorder"
        minHeight={80}
        testID="reject-note"
      />
      <Text color="$muted" fontSize="$2">
        {t('crm.leadResearch.rejectNoteHint', { vars: { max: CRM_DECISION_NOTE_MAX } })}
      </Text>
    </ConfirmDialog>
  );
}

/** The confirmation for whichever decision is pending; mounted fresh each time, so the switch and note start empty. */
export function DecisionDialogs({ actions }: Readonly<Props>) {
  if (actions.pending?.kind === 'approve') return <ApproveDialog actions={actions} />;
  if (actions.pending?.kind === 'reject') return <RejectDialog actions={actions} />;
  return null;
}
