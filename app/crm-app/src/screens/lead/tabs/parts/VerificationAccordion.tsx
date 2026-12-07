import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { CrmTone } from '@duncit/utils';
import {
  isVerificationSettled,
  rejectReasonOf,
  STATUS_META,
  VERIFICATION_LABEL_KEYS,
  vendorCheckNoteKey,
  verificationOnFile,
  type VerificationTone,
} from '@duncit/verification';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { RADII } from '@/constants/design';
import { ToneChip } from '@/components/ToneChip';
import type { CrmAppLeadVerificationsQuery } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

export type VerificationRowItem =
  CrmAppLeadVerificationsQuery['crmLeadVerifications']['verifications'][number];

/** The shared verification tone in the app's chip colours (the portal's chip colours). */
const TONE: Record<VerificationTone, CrmTone> = {
  neutral: 'default',
  pending: 'warning',
  success: 'success',
  error: 'error',
};

/**
 * One verification of the lead's account as its own accordion — green once it
 * is done (closed), yellow while it is not (open): the portal's
 * VerificationCardShell, read-only.
 */
export function VerificationAccordion({ item }: Readonly<{ item: VerificationRowItem }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const verified = isVerificationSettled(item.status);
  const [open, setOpen] = useState(!verified);
  const meta = STATUS_META[item.status];
  const reason = rejectReasonOf(item);
  const vendorNote = vendorCheckNoteKey(item);
  const recordName = vendorNote ? item.vendor_check?.registered_name : null;
  const onFile = verificationOnFile(item);
  // Icons take a raw colour; the box reads the same tone as theme tokens.
  const ink = (verified ? theme.success : theme.warning)?.val;
  const title = t(VERIFICATION_LABEL_KEYS[item.type]);

  return (
    <YStack
      testID={`verification-${item.type}`}
      borderWidth={1}
      borderColor={verified ? '$success' : '$warning'}
      borderRadius={RADII.md}
      backgroundColor={verified ? '$successSoft' : '$warningSoft'}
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
        gap="$2"
        padding="$3"
      >
        <MaterialIcons name={verified ? 'check-circle' : 'pending'} size={20} color={ink} />
        <XStack flex={1} alignItems="center" gap="$2" flexWrap="wrap">
          <Text fontWeight="700">{title}</Text>
          <ToneChip
            label={t(meta.labelKey)}
            tone={TONE[meta.tone]}
            testID={`verification-status-${item.type}`}
          />
        </XStack>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={22} color={ink} />
      </XStack>
      {open ? (
        <YStack
          gap="$1"
          paddingHorizontal="$3"
          paddingBottom="$3"
          testID={`verification-${item.type}-body`}
        >
          {reason ? (
            <Text color="$danger" fontSize="$2" testID={`verification-${item.type}-reject-reason`}>
              {reason}
            </Text>
          ) : null}
          {vendorNote ? (
            <Text color="$muted" fontSize="$2" testID={`verification-${item.type}-vendor-note`}>
              {t(vendorNote)}
            </Text>
          ) : null}
          {recordName ? (
            <Text color="$muted" fontSize="$2" testID={`verification-${item.type}-record-name`}>
              {t('verification.recordName')}: {recordName}
            </Text>
          ) : null}
          {onFile ? (
            <Text fontSize="$2" testID={`lead-verification-${item.type}-on-file`}>
              {t(onFile.labelKey)}: {onFile.value}
            </Text>
          ) : null}
        </YStack>
      ) : null}
    </YStack>
  );
}
