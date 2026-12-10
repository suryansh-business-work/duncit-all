import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';

import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { AnswerCopy } from './answer-copy';

interface Props {
  testID: string;
  /** The sheet's words (`offerAnswerCopy`). */
  copy: AnswerCopy;
  confirmLabel: string;
  destructive: boolean;
  /** Confirm waits (e.g. while a payout preview loads or refuses). */
  disabled?: boolean;
  busy: boolean;
  /** Why the server refused the answer; the sheet stays open to show it. */
  error: string | null;
  onClose: () => void;
  /** The form's submit: runs its own validation before answering. */
  onSubmit: () => Promise<void>;
  /** What the answer asks for, below its message. */
  children?: ReactNode;
}

/**
 * The frame every answer to a booking offer shares — its title, the server's
 * refusal, what the answer does and Cancel / Confirm — so the accept, reject and
 * the host's accept with pod terms read and behave as one sheet.
 */
export function AnswerSheetFrame({
  testID,
  copy,
  confirmLabel,
  destructive,
  disabled,
  busy,
  error,
  onClose,
  onSubmit,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID={testID}
      title={copy.title}
      closeLabel={t('availability.offers.cancel')}
      variant="center"
      dismissOnBackdrop={!busy}
      showCloseButton={false}
      footer={
        <ConfirmFooter
          cancelLabel={t('availability.offers.cancel')}
          confirmLabel={confirmLabel}
          busy={busy}
          disabled={disabled}
          destructive={destructive}
          cancelTestID="offer-answer-cancel"
          confirmTestID="offer-answer-confirm"
          onCancel={onClose}
          onConfirm={() => fireAndForget(onSubmit())}
        />
      }
    >
      <YStack gap={12}>
        {error ? (
          <Text testID="offer-answer-error" role="alert" fontSize={13} color="$danger">
            {error}
          </Text>
        ) : null}
        <Text fontSize={14} color="$muted">
          {copy.message}
        </Text>
        {children}
      </YStack>
    </DuncitDialog>
  );
}
