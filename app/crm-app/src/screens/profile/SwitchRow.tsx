import { Spinner, Text, XStack, YStack } from 'tamagui';

import { Toggle } from '@/components/Toggle';
import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  label: string;
  description: string;
  checked: boolean;
  /** Locked rows are shown, never hidden: "will I still get my code?" is the question people have. */
  locked: boolean;
  /** Why it is locked, as a chip beside the label. */
  lockedLabel?: string;
  busy: boolean;
  onChange: (enabled: boolean) => void;
  testID: string;
}

/** One preference with its switch: a mail or WhatsApp category, a code channel, or the profile's privacy. */
export function SwitchRow({
  label,
  description,
  checked,
  locked,
  lockedLabel,
  busy,
  onChange,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack gap="$3" alignItems="center" paddingVertical="$2" testID={testID}>
      <YStack flex={1} gap="$1">
        <XStack gap="$2" alignItems="center" flexWrap="wrap">
          <Text fontWeight="600">{label}</Text>
          {locked && lockedLabel ? <ToneChip label={lockedLabel} tone="default" /> : null}
        </XStack>
        {description ? (
          <Text color="$muted" fontSize="$2">
            {description}
          </Text>
        ) : null}
      </YStack>
      {busy ? (
        <YStack
          width={MOBILE.touch}
          height={MOBILE.touch}
          alignItems="center"
          justifyContent="center"
          aria-busy
          aria-label={t('crmApp.common.loading')}
        >
          <Spinner color="$accentText" />
        </YStack>
      ) : (
        <Toggle
          checked={checked}
          onChange={onChange}
          label={label}
          disabled={locked}
          testID={`${testID}-switch`}
        />
      )}
    </XStack>
  );
}
