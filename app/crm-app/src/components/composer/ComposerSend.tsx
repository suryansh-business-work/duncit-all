import { Spinner, XStack } from 'tamagui';

import { IconButton } from '@/components/mobile/IconButton';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  label: string;
  /** The message is on its way: a spinner stands in for the button. */
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}

/** A chat's round Send, an up arrow on the accent wash; a spinner while sending. */
export function ComposerSend({ label, busy, disabled, onPress, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  if (busy) {
    return (
      <XStack
        width={MOBILE.touch}
        height={MOBILE.touch}
        alignItems="center"
        justifyContent="center"
        role="progressbar"
        aria-label={t('crmApp.composer.sending')}
        aria-busy
        testID={`${testID}-busy`}
      >
        <Spinner color="$accentText" />
      </XStack>
    );
  }
  return (
    <IconButton
      icon={{ name: 'arrow-upward' }}
      label={label}
      onPress={onPress}
      disabled={disabled}
      variant="filled"
      testID={testID}
    />
  );
}
