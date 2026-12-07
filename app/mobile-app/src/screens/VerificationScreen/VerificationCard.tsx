import { useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { PRESS_STYLE, SOFT_ALPHA, withAlpha } from '@duncit/buttons-native';
import {
  isVerificationSettled,
  rejectReasonOf,
  STATUS_META,
  VERIFICATION_LABEL_KEYS,
  vendorCheckNoteKey,
  type VerificationTone,
} from '@duncit/verification';
import { Text, XStack, YStack } from 'tamagui';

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

/** One verification type as its own accordion: green when it is done, yellow
 * while it still needs the person. A done one starts closed (nothing to do), an
 * open one starts expanded so the action is right there — the mWeb twin is the
 * MUI Accordion in @duncit/verification's VerificationCardShell.
 *
 * The status table, the labels and the settled/locked rules come from
 * @duncit/verification — the same ones mWeb and the partner console render. */
export function VerificationCard({
  item,
  children,
}: Readonly<{ item: Verification; children?: ReactNode }>) {
  const { t } = useTranslation();
  const { success, warning } = useThemeColors();
  const verified = isVerificationSettled(item.status);
  const [open, setOpen] = useState(!verified);
  const meta = STATUS_META[item.status];
  const reason = rejectReasonOf(item);
  const vendorNote = vendorCheckNoteKey(item);
  const recordName = vendorNote ? item.vendor_check?.registered_name : null;
  const tone = verified ? success : warning;
  const title = t(VERIFICATION_LABEL_KEYS[item.type]);

  return (
    <YStack
      testID={`verification-${item.type}`}
      borderRadius={16}
      borderWidth={1}
      borderColor={tone}
      backgroundColor={withAlpha(tone, SOFT_ALPHA)}
      overflow="hidden"
    >
      <XStack
        testID={`verification-${item.type}-toggle`}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={`${title}, ${t(meta.labelKey)}`}
        onPress={() => setOpen((value) => !value)}
        pressStyle={PRESS_STYLE.control}
        alignItems="center"
        gap={12}
        padding={16}
      >
        <MaterialIcons name={verified ? 'check-circle' : 'pending'} size={22} color={tone} />
        <YStack flex={1} gap={6}>
          <Text
            testID={`verification-${item.type}-title`}
            role="heading"
            fontSize={16}
            fontWeight="600"
            color="$color"
          >
            {title}
          </Text>
          <XStack
            testID={`verification-status-${item.type}`}
            alignSelf="flex-start"
            height={24}
            paddingHorizontal={10}
            alignItems="center"
            borderRadius={999}
            backgroundColor={TONE_TOKEN[meta.tone]}
          >
            <Text fontSize={12} fontWeight="600" color="$onPrimary">
              {t(meta.labelKey)}
            </Text>
          </XStack>
        </YStack>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={24} color={tone} />
      </XStack>
      {/* Stays mounted while closed, as MUI's Accordion keeps its details, so a
          half-typed form survives a collapse. */}
      <YStack
        testID={`verification-${item.type}-body`}
        display={open ? 'flex' : 'none'}
        gap={12}
        paddingHorizontal={16}
        paddingBottom={16}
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
        {children}
      </YStack>
    </YStack>
  );
}
