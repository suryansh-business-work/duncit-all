import { Text } from 'tamagui';

import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { PairingNote } from './usePairing';

/** The line under a pairing step: an error read out at once, or a calm note. */
export function PairingNoteLine({ note }: Readonly<{ note: PairingNote | null }>) {
  const { t } = useStudioCopy();
  if (!note) return null;
  const error = note.tone === 'error';
  return (
    <Text
      testID="pairing-note"
      role={error ? 'alert' : undefined}
      aria-live="polite"
      fontSize={15}
      color={error ? '$danger' : '$muted'}
    >
      {t(note.key)}
    </Text>
  );
}
