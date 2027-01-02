import type { ReactNode } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitDialog } from '@/components/DuncitDialog';
import { FieldErrorContext } from '@/components/Field/fieldErrors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  id: string;
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A checkout's sheet. mWeb twin: checkout-page/CheckoutSheet. */
export function CheckoutSheet({ id, open, title, onClose, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <DuncitDialog
      testID={`checkout-sheet-${id}`}
      open={open}
      title={title}
      closeLabel={t('mweb.common.close')}
      onClose={onClose}
    >
      {/* A field in here must not register with the page's scroll-to-error. */}
      <FieldErrorContext.Provider value={null}>
        <YStack gap={spacing.md}>{children}</YStack>
      </FieldErrorContext.Provider>
    </DuncitDialog>
  );
}
