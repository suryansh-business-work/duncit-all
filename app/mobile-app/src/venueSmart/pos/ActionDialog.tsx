import type { ReactNode } from 'react';
import { XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import type { VsPosBillFragment } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { ErrorLine } from './PosBits';
import type { PosWrite } from './usePosWrite';

/** What every step on an open bill gets. */
export interface BillActionProps {
  open: boolean;
  bill: VsPosBillFragment;
  write: PosWrite;
  onClose: () => void;
  /** The server's bill after the step. */
  onDone: (next: VsPosBillFragment) => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  testID: string;
  title: string;
  subtitle?: string;
  /** The one button, e.g. "Apply ₹60 off". */
  confirmLabel: string;
  onConfirm: () => void;
  busy: boolean;
  error: string | null;
  danger?: boolean;
  disabled?: boolean;
  /** Where Close sits: beside the button, under it, or nowhere for a "Done" step. */
  close?: 'beside' | 'below' | 'none';
  children: ReactNode;
}

/** A short sheet with its content, Close and one action button; the failure shows above them. */
export function ActionDialog({
  open,
  onClose,
  testID,
  title,
  subtitle,
  confirmLabel,
  onConfirm,
  busy,
  error,
  danger = false,
  disabled = false,
  close = 'beside',
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = (
    <DuncitButton
      testID={`${testID}-confirm`}
      label={confirmLabel}
      tone={danger ? 'danger' : undefined}
      size="lg"
      fullWidth
      loading={busy}
      disabled={disabled}
      onPress={onConfirm}
    />
  );
  const dismiss = (
    <DuncitButton
      testID={`${testID}-dismiss`}
      label={t('venueSmartPos.common.close')}
      variant="outline"
      tone="neutral"
      size="lg"
      fullWidth
      disabled={busy}
      onPress={onClose}
    />
  );
  let actions = confirm;
  if (close === 'beside') {
    actions = (
      <XStack gap={8}>
        <YStack flex={1}>{dismiss}</YStack>
        <YStack flex={1}>{confirm}</YStack>
      </XStack>
    );
  } else if (close === 'below') {
    actions = (
      <YStack gap={8}>
        {confirm}
        {dismiss}
      </YStack>
    );
  }
  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID={testID}
      title={title}
      subtitle={subtitle}
      closeLabel={t('venueSmartPos.common.close')}
      dismissOnBackdrop={!busy}
      footer={
        <YStack gap={8}>
          <ErrorLine testID={`${testID}-error`} message={error} />
          {actions}
        </YStack>
      }
    >
      {children}
    </DuncitDialog>
  );
}
