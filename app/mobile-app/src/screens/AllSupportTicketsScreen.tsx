import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { ListSkeleton } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { EmptyState } from '@/components/EmptyState';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDateTime } from '@/utils/date-format';
import { useUnifiedTickets, type UnifiedTicket } from '@/hooks/useUnifiedTickets';
import type { RootStackParamList } from '@/navigation/types';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { RefreshScrollView } from '@/components/PullToRefresh';

const SOURCE_LABEL: Record<string, string> = {
  TICKET: 'Support Ticket',
  SOS: 'SOS',
  CALLBACK: 'Callback Request',
  CHAT: 'Chat with Us',
};

/** Each source's icon is its support tool's own. */
const SOURCE_ICON: Record<string, ComponentProps<typeof MaterialIcons>['name']> = {
  TICKET: 'confirmation-number',
  SOS: 'sos',
  CALLBACK: 'phone-callback',
  CHAT: 'forum',
};

/** A small soft pill — the source and status labels on a row. */
function SoftPill({ label }: Readonly<{ label: string }>) {
  return (
    <XStack
      borderRadius={999}
      paddingHorizontal={spacing.sm}
      paddingVertical={spacing.xs}
      backgroundColor="$soft"
    >
      <Text fontSize={11} fontWeight="600" color="$color">
        {label}
      </Text>
    </XStack>
  );
}

interface TicketLineProps {
  row: UnifiedTicket;
  isFirst: boolean;
  onOpen: (row: UnifiedTicket) => void;
}

/** One unified request row — source icon, title, number and date, then pills. */
function TicketLine({ row, isFirst, onOpen }: Readonly<TicketLineProps>) {
  const { accent } = useThemeColors();
  return (
    <XStack
      testID={`all-ticket-${row.ticket_no}`}
      role="button"
      tabIndex={0}
      aria-label={row.title}
      onPress={() => onOpen(row)}
      gap={12}
      paddingHorizontal={16}
      paddingVertical={spacing.md}
      borderTopWidth={isFirst ? 0 : 1}
      borderTopColor="$borderColor"
      alignItems="center"
      pressStyle={PRESS_STYLE.row}
    >
      <YStack
        width={40}
        height={40}
        borderRadius={20}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$soft"
      >
        <MaterialIcons name={SOURCE_ICON[row.source] ?? 'help-outline'} size={20} color={accent} />
      </YStack>
      <YStack flex={1} gap={4}>
        <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
          {row.title}
        </Text>
        <Text fontSize={12} color="$muted">
          {[row.ticket_no, formatDateTime(row.created_at)].filter(Boolean).join(' · ')}
        </Text>
        <XStack gap={8}>
          <SoftPill label={SOURCE_LABEL[row.source] ?? row.source} />
          <SoftPill label={row.status} />
        </XStack>
      </YStack>
    </XStack>
  );
}

/** One list of every support request the user has raised — across SOS,
 * callbacks, support tickets and chat, with prefixed ticket numbers. */
export function AllSupportTicketsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { rows, isLoading, error } = useUnifiedTickets();

  const open = (row: UnifiedTicket) => {
    if (row.source === 'TICKET') navigation.navigate('TicketDetails', { ticketId: row.id });
    else if (row.source === 'CHAT') navigation.navigate('LiveChat');
  };

  let body: React.ReactNode;
  if (isLoading && rows.length === 0) {
    body = <ListSkeleton testID="all-tickets-loading" count={4} />;
  } else if (error) {
    body = (
      <Text testID="all-tickets-error" textAlign="center" color="$muted" paddingVertical={40}>
        {error}
      </Text>
    );
  } else if (rows.length === 0) {
    body = (
      <EmptyState
        testID="all-tickets-empty"
        icon="history"
        title={t('mweb.supportHub.youHaveNotRaisedAnySupport')}
      />
    );
  } else {
    body = (
      <SurfaceCard padding={0} overflow="hidden">
        {rows.map((row, index) => (
          <RiseItem key={`${row.source}-${row.id}`} index={index}>
            <TicketLine row={row} isFirst={index === 0} onOpen={open} />
          </RiseItem>
        ))}
      </SurfaceCard>
    );
  }

  return (
    <StackScreen title={t('mweb.common.allSupportTickets')} testID="all-support-tickets-screen">
      <RefreshScrollView
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          gap: 12,
          paddingBottom: 24,
        }}
      >
        {body}
      </RefreshScrollView>
    </StackScreen>
  );
}
