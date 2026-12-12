import { createContext, useContext } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Whether the stepper is a Club Admin editing an existing pod — the only time
 * a field's host-lock matters. Off for a host's own Create Pod and for a new
 * pod, where nobody has a host's view of it yet.
 */
export const HostLockNotesContext = createContext(false);

/**
 * - `locked`: the host has no way to change it at all;
 * - `schedule`: the date, time and place — a host asks through a change
 *   request, and saving a change here tells every booked guest;
 * - `spotsUpOnly`: a host may raise the spots, never lower them;
 * - `details`: the Details page, where the title, description and media ARE
 *   the host's, and the rest is not.
 */
export type HostLockKind = 'locked' | 'schedule' | 'spotsUpOnly' | 'details';

/**
 * The warning under a field the pod's host cannot change on their own live
 * pod. A host edits through `hostUpdatePod` (title, description, media, reel,
 * spots upwards, Smart Incentive); everything else is the club admin's or the
 * staff's. Same words as `@duncit/pod-form`'s HostLockedNote on mWeb and the
 * Partners console (rule 27).
 */
export function HostLockedNote({ kind = 'locked' }: Readonly<{ kind?: HostLockKind }>) {
  const show = useContext(HostLockNotesContext);
  const { t } = useTranslation();
  const { warning } = useThemeColors();
  if (!show) return null;
  return (
    <XStack
      testID={`create-pod-host-locked-${kind}`}
      role="note"
      gap={8}
      alignItems="flex-start"
      borderWidth={1}
      borderColor="$warning"
      borderRadius={14}
      padding={12}
    >
      <MaterialIcons name="lock-outline" size={16} color={warning} />
      <Text flex={1} fontSize={13} color="$color">
        {t(`podForm.hostLock.${kind}`)}
      </Text>
    </XStack>
  );
}
