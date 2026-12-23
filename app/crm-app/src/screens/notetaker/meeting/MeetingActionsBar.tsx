import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import type { ButtonTone, ButtonVariant } from '@duncit/buttons-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { meetingActions } from '@/features/notetaker/meetingRules';
import type { MeetingDetail } from '@/features/notetaker/types';
import { useMeetingActions, type MeetingAction } from '@/features/notetaker/useMeetingActions';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';

const SCOPE = 'crm-app/NotetakerMeetingActions';

/** What each action says when it worked (literal keys, so the localization gate sees them). */
const DONE: Record<
  Exclude<MeetingAction, 'delete' | 'export'>,
  (t: Translate, savedToCrm: boolean) => string
> = {
  joinNow: (t) => t('notetaker.toast.joining'),
  stop: (t) => t('notetaker.toast.stopped'),
  cancel: (t) => t('notetaker.toast.cancelled'),
  retry: (t) => t('notetaker.toast.retried'),
  regenerate: (t) => t('notetaker.toast.regenerating'),
  review: (t, savedToCrm) =>
    savedToCrm ? t('notetaker.toast.savedToCrm') : t('notetaker.toast.reviewed'),
};

interface Button {
  action: MeetingAction;
  label: string;
  variant: ButtonVariant;
  tone?: ButtonTone;
}

interface Props {
  meeting: MeetingDetail;
  onChanged: () => void;
  onDeleted: () => void;
}

/**
 * A meeting's actions in its state: Join now, Stop, Cancel, Retry, Regenerate,
 * Export (to the share sheet as Markdown), Review & save to CRM or Mark
 * reviewed, and Delete after a confirm.
 */
export function MeetingActionsBar({ meeting, onChanged, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const allowed = meetingActions(meeting);
  const saveToCrm = allowed.review === 'crm';
  const actions = useMeetingActions({
    id: meeting.id,
    saveToCrm,
    onChanged,
    onDeleted,
    fallbackError: t('crmApp.common.saveFailed'),
    cannotShare: t('crmApp.listTools.cannotShare'),
  });
  const buttons: Button[] = [
    ...(allowed.review
      ? [
          {
            action: 'review' as const,
            label: saveToCrm
              ? t('notetaker.actions.reviewSave')
              : t('notetaker.actions.markReviewed'),
            variant: 'solid' as const,
          },
        ]
      : []),
    ...(allowed.joinNow
      ? [
          {
            action: 'joinNow' as const,
            label: t('notetaker.actions.joinNow'),
            variant: 'solid' as const,
          },
        ]
      : []),
    ...(allowed.stop
      ? [
          {
            action: 'stop' as const,
            label: t('notetaker.actions.stop'),
            variant: 'solid' as const,
            tone: 'danger' as const,
          },
        ]
      : []),
    ...(allowed.retry
      ? [
          {
            action: 'retry' as const,
            label: t('notetaker.actions.retry'),
            variant: 'outline' as const,
          },
        ]
      : []),
    ...(allowed.regenerate
      ? [
          {
            action: 'regenerate' as const,
            label: t('notetaker.actions.regenerate'),
            variant: 'outline' as const,
          },
        ]
      : []),
    ...(allowed.exportable
      ? [
          {
            action: 'export' as const,
            label: t('notetaker.actions.exportMarkdown'),
            variant: 'outline' as const,
          },
        ]
      : []),
    ...(allowed.cancel
      ? [
          {
            action: 'cancel' as const,
            label: t('notetaker.actions.cancel'),
            variant: 'outline' as const,
            tone: 'danger' as const,
          },
        ]
      : []),
  ];
  const perform = (action: MeetingAction) =>
    fireAndForget(actions.perform(action), logs.crmApp, SCOPE, action);
  const doneAction = actions.done;

  return (
    <YStack gap="$2" testID="meeting-actions">
      <XStack flexWrap="wrap" gap="$2">
        {buttons.map((button) => (
          <DuncitButton
            key={button.action}
            label={button.label}
            onPress={() => perform(button.action)}
            variant={button.variant}
            tone={button.tone}
            size="sm"
            loading={actions.busy === button.action}
            disabled={actions.busy !== null}
            testID={`meeting-${button.action}`}
          />
        ))}
        {allowed.remove ? (
          <DuncitButton
            label={t('notetaker.actions.delete')}
            onPress={() => setConfirming(true)}
            variant="ghost"
            tone="danger"
            size="sm"
            disabled={actions.busy !== null}
            testID="meeting-delete"
          />
        ) : null}
      </XStack>
      {doneAction && doneAction !== 'export' && doneAction !== 'delete' ? (
        <Text color="$success" role="status" aria-live="polite" testID="meeting-action-done">
          {DONE[doneAction](t, Boolean(meeting.crm_activity_id))}
        </Text>
      ) : null}
      {actions.error && !confirming ? (
        <Text color="$danger" role="alert" testID="meeting-action-error">
          {actions.error}
        </Text>
      ) : null}
      <ConfirmDialog
        open={confirming}
        title={t('notetaker.confirm.deleteTitle')}
        message={t('notetaker.confirm.deleteMessage')}
        confirmLabel={t('notetaker.actions.delete')}
        cancelLabel={t('shell.common.cancel')}
        danger
        busy={actions.busy === 'delete'}
        error={actions.error}
        onConfirm={() => perform('delete')}
        onCancel={() => setConfirming(false)}
        testID="meeting-delete-confirm"
      />
    </YStack>
  );
}
