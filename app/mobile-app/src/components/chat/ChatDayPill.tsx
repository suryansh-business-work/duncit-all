import { Text } from 'tamagui';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { relativeDay } from '@/utils/support-chat';

/** The day a run of messages was sent: Today, Yesterday, or the admin's date format. */
export function ChatDayPill({ iso, timeZone }: Readonly<{ iso: string; timeZone: string }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const day = relativeDay(iso, timeZone);
  let label = formatDate(iso);
  if (day === 'TODAY') label = t('mweb.chatRoom.today');
  if (day === 'YESTERDAY') label = t('mweb.chatRoom.yesterday');

  return (
    <Text
      alignSelf="center"
      marginVertical={8}
      fontSize={11}
      fontWeight="700"
      color="$muted"
      backgroundColor="$soft"
      borderRadius={999}
      overflow="hidden"
      paddingHorizontal={12}
      paddingVertical={4}
    >
      {label}
    </Text>
  );
}
