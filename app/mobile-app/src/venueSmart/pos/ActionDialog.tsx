import type { ReactNode } from 'react';
import { YStack } from 'tamagui';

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
  children: ReactNode;
}

/** A short sheet with its content and one button; the failure shows above the button. */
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
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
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
        </YStack>
      }
    >
      {children}
    </DuncitDialog>
  );
}
