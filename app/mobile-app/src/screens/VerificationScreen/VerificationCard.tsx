import { createContext, useContext, useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  isVerificationSettled,
  rejectReasonOf,
  STATUS_META,
  VERIFICATION_LABEL_KEYS,
  vendorCheckNoteKey,
  type VerificationTone,
} from '@duncit/verification';
import { Text, XStack, YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { PinnedActions } from '@/components/PinnedActions';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { Verification } from '@/hooks/useVerifications';

/** Status tone → the theme token its chip fills with — the same four colours
 * mWeb's MUI Chip reads (default / warning / success / error), but from the
 * live theme rather than fixed hex. */
const TONE_TOKEN: Record<VerificationTone, string> = {
  neutral: '$muted',
  pending: '$warning',
  success: '$success',
  error: '$danger',
};

/** True on a check's own page: its card starts open, even once verified. */
export const CardOpenContext = createContext(false);

/** Whether the card around a form is expanded. */
const CardExpandedContext = createContext(true);

/** A card's main action: pinned under the screen while the card is open; a closed
 * card keeps it with its hidden body, as MUI's Accordion does on mWeb. */
export function CardAction({
  children,
  testID,
}: Readonly<{ children: ReactNode; testID: string }>) {
  if (!useContext(CardExpandedContext)) return <>{children}</>;
  return <PinnedActions testID={testID}>{children}</PinnedActions>;
}

/** One verification type as its own accordion on a plain card: the name, the
 * status at the top right and a chevron. A done one starts closed (nothing to
 * do), an open one starts expanded so the action is right there — the mWeb twin
 * is the MUI Accordion in @duncit/verification's VerificationCardShell.
 *
 * The status table, the labels and the settled/locked rules come from
 * @duncit/verification — the same ones mWeb and the partner console render. */
export function VerificationCard({
  item,
  children,
}: Readonly<{ item: Verification; children?: ReactNode }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const verified = isVerificationSettled(item.status);
  const [open, setOpen] = useState(useContext(CardOpenContext) || !verified);
  const meta = STATUS_META[item.status];
  const reason = rejectReasonOf(item);
  const vendorNote = vendorCheckNoteKey(item);
  const recordName = vendorNote ? item.vendor_check?.registered_name : null;
  const title = t(VERIFICATION_LABEL_KEYS[item.type]);

  return (
    <SurfaceCard testID={`verification-${item.type}`} padding={0} overflow="hidden">
      <XStack
        testID={`verification-${item.type}-toggle`}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={`${title}, ${t(meta.labelKey)}`}
        onPress={() => setOpen((value) => !value)}
        pressStyle={PRESS_STYLE.control}
        alignItems="center"
        gap={spacing.md}
        padding={spacing.card}
      >
        <Text
          testID={`verification-${item.type}-title`}
          role="heading"
          flex={1}
          fontSize={18}
          fontWeight="700"
          color="$color"
        >
          {title}
        </Text>
        <XStack
          testID={`verification-status-${item.type}`}
          height={24}
          paddingHorizontal={spacing.sm}
          alignItems="center"
          borderRadius={999}
          backgroundColor={TONE_TOKEN[meta.tone]}
        >
          <Text fontSize={12} fontWeight="600" color="$onPrimary">
            {t(meta.labelKey)}
          </Text>
        </XStack>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={24} color={muted} />
      </XStack>
      {/* Stays mounted while closed, as MUI's Accordion keeps its details, so a
          half-typed form survives a collapse. */}
      <YStack
        testID={`verification-${item.type}-body`}
        display={open ? 'flex' : 'none'}
        gap={spacing.md}
        paddingHorizontal={spacing.card}
        paddingBottom={spacing.card}
      >
        {reason ? (
          <Text fontSize={12} color="$danger">
            {reason}
          </Text>
        ) : null}
        {vendorNote ? (
          <Text testID={`verification-${item.type}-vendor-note`} fontSize={12} color="$muted">
            {t(vendorNote)}
          </Text>
        ) : null}
        {recordName ? (
          <Text testID={`verification-${item.type}-record-name`} fontSize={12} color="$muted">
            {t('verification.recordName')}: {recordName}
          </Text>
        ) : null}
        <CardExpandedContext.Provider value={open}>{children}</CardExpandedContext.Provider>
      </YStack>
    </SurfaceCard>
  );
}
