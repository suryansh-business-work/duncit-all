import { TextInput } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { roleLabelKey } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { formatDateTime } from '@/utils/date-format';
import { AskHistoryRow } from './AskHistoryRow';
import type { AskConversationItem } from './useAskHistory';

interface Props {
  items: AskConversationItem[];
  loading: boolean;
  hasMore: boolean;
  activeId: string | null;
  search: string;
  onSearch: (value: string) => void;
  onOpen: (id: string) => void;
  onDelete: (item: AskConversationItem) => void;
  onMore: () => void;
}

/** The chats tab: the search box, then one card per conversation — the twin of mWeb's HistoryChats. */
export function AskHistoryChats({
  items,
  loading,
  hasMore,
  activeId,
  search,
  onSearch,
  onOpen,
  onDelete,
  onMore,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted, color: ink } = useThemeColors();
  return (
    <YStack gap={12}>
      <XStack
        alignItems="center"
        gap={8}
        paddingHorizontal={16}
        minHeight={48}
        borderRadius={999}
        borderWidth={1}
        borderColor="$inputBorder"
        backgroundColor="$surface"
      >
        <MaterialIcons name="search" size={20} color={muted} />
        <TextInput
          value={search}
          onChangeText={onSearch}
          placeholder={t('askDuncit.history.search')}
          placeholderTextColor={muted}
          accessibilityLabel={t('askDuncit.history.search')}
          style={{ flex: 1, color: ink, fontSize: 15, paddingVertical: 8 }}
        />
      </XStack>
      {loading && !items.length && <Spinner size="small" />}
      {!loading && !items.length && (
        <Text fontSize={13} color="$muted">
          {t('askDuncit.history.empty')}
        </Text>
      )}
      <YStack gap={8}>
        {items.map((item) => (
          <AskHistoryRow
            key={item.id}
            chat
            title={item.title || t('askDuncit.history.untitled')}
            detail={`${t(roleLabelKey(item.role_key))}${item.last_message_at ? ` · ${formatDateTime(item.last_message_at)}` : ''}`}
            current={item.id === activeId}
            removeLabel={t('askDuncit.history.delete')}
            onOpen={() => onOpen(item.id)}
            onRemove={() => onDelete(item)}
          />
        ))}
      </YStack>
      {hasMore && (
        <DuncitButton
          size="sm"
          variant="ghost"
          tone="neutral"
          label={t('askDuncit.history.more')}
          onPress={onMore}
        />
      )}
    </YStack>
  );
}
