import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialNotice } from '@/hooks/useTutorialActions';

/** What just happened, over the feed: a failure, or a quiet confirmation. */
export function TutorialNoticeBar({
  notice,
  onDismiss,
}: Readonly<{ notice: TutorialNotice; onDismiss: () => void }>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID="tutorials-notice"
      marginHorizontal={16}
      marginBottom={8}
      padding={10}
      borderRadius={12}
      backgroundColor="$soft"
      gap={6}
    >
      <Text
        role={notice.failed ? 'alert' : 'status'}
        fontSize={13}
        color={notice.failed ? '$danger' : '$color'}
      >
        {notice.text}
      </Text>
      <DuncitButton
        testID="tutorials-notice-dismiss"
        label={t('mweb.tutorials.close')}
        onPress={onDismiss}
        variant="ghost"
        size="sm"
      />
    </YStack>
  );
}
