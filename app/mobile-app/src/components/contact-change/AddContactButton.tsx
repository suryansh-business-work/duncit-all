import { useState } from 'react';
import type { ContactChannel } from '@duncit/utils';
import type { ButtonVariant } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { useMeStore } from '@/stores/me.store';
import { fireAndForget } from '@/utils/fire-and-forget';
import { ChangeContactSheet } from './ChangeContactSheet';

interface Props {
  channel: ContactChannel;
  label: string;
  testID: string;
  variant?: ButtonVariant;
  /** Told once the address or number is stored on the account. */
  onAdded?: () => void;
}

/**
 * The way out of a feature that needs a contact the account does not hold: the
 * profile's own add-and-prove sheet, opened where the member already is.
 */
export function AddContactButton({
  channel,
  label,
  testID,
  variant = 'solid',
  onAdded,
}: Readonly<Props>) {
  const me = useMeStore((s) => s.data?.me ?? null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <DuncitButton
        testID={testID}
        label={label}
        variant={variant}
        fullWidth
        onPress={() => setOpen(true)}
      />
      <ChangeContactSheet
        channel={open ? channel : null}
        snapshot={me ?? {}}
        onClose={() => setOpen(false)}
        onSaved={() => {
          fireAndForget(useMeStore.getState().refetch());
          onAdded?.();
        }}
      />
    </>
  );
}
