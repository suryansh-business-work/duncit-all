import { Text, XStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  label: string;
  value?: string | null;
  testID?: string;
}

/** A label and its value on one line; a dash when nothing is known. */
export function FactRow({ label, value, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack justifyContent="space-between" gap="$3" paddingVertical="$1" testID={testID}>
      <Text color="$muted">{label}</Text>
      <Text fontWeight="600" flexShrink={1} textAlign="right" selectable>
        {value || t('crmApp.common.dash')}
      </Text>
    </XStack>
  );
}
