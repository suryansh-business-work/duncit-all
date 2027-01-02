import { useEffect, useState } from 'react';
import { Modal, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, XStack, YStack } from 'tamagui';
import { logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { PillTabs } from '@/components/PillTabs';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { AskBackButton } from './AskBackButton';
import { AskGround } from './AskGround';
import { AskHistoryChats } from './AskHistoryChats';
import { AskHistoryMemory } from './AskHistoryMemory';
import { useAskHistory, type AskConversationItem } from './useAskHistory';

type HistoryTab = 'chats' | 'memory';

interface Props {
  open: boolean;
  activeId: string | null;
  showMemory: boolean;
  onClose: () => void;
  onOpenConversation: (id: string) => void;
  onDeletedActive: () => void;
}

/** Chat history and memory, on a screen of their own — the Tamagui twin of mWeb's HistoryDrawer. */
export function AskHistorySheet({
  open,
  activeId,
  showMemory,
  onClose,
  onOpenConversation,
  onDeletedActive,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<HistoryTab>('chats');
  const [search, setSearch] = useState('');
  const [deleting, setDeleting] = useState<AskConversationItem | null>(null);
  const [error, setError] = useState(false);
  const history = useAskHistory(open, showMemory, search);

  // A failure belongs to the visit it happened on, not to the next one.
  useEffect(() => {
    if (open) setError(false);
  }, [open]);

  const confirmDelete = async () => {
    const target = deleting;
    setDeleting(null);
    if (!target) return;
    setError(false);
    try {
      await history.remove(target.id);
      if (target.id === activeId) onDeletedActive();
    } catch (failure) {
      logs.mobileApp.warn('ask-duncit', 'delete', { error: failure });
      setError(true);
    }
  };

  const forget = async (id: string) => {
    setError(false);
    try {
      await history.forget(id);
    } catch (failure) {
      logs.mobileApp.warn('ask-duncit', 'forget', { error: failure });
      setError(true);
    }
  };

  const shownTab = showMemory ? tab : 'chats';
  const tabs = [
    {
      key: 'chats' as const,
      labelKey: 'askDuncit.history.chatsTab',
      suffix: `${history.items.length}${history.hasMore ? '+' : ''}`,
    },
    {
      key: 'memory' as const,
      labelKey: 'askDuncit.history.memoryTab',
      suffix: String(history.facts.length),
    },
  ];

  return (
    <Modal
      visible={open}
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape']}
    >
      <ModalThemeScope>
        <YStack
          flex={1}
          testID="ask-duncit-history"
          backgroundColor="$background"
          paddingTop={insets.top}
          onAccessibilityEscape={onClose}
        >
          <AskGround />
          <XStack alignItems="center" gap={12} paddingHorizontal={16} paddingVertical={12}>
            <AskBackButton onPress={onClose} />
            <Text flex={1} fontSize={20} fontWeight="700" color="$color" role="heading">
              {t('askDuncit.history.title')}
            </Text>
          </XStack>
          {showMemory && (
            <PillTabs
              tabs={tabs}
              value={tab}
              onChange={setTab}
              ariaLabel={t('askDuncit.history.title')}
              testIDPrefix="ask-duncit-history-tab"
            />
          )}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, paddingBottom: 16 + insets.bottom, gap: 8 }}
          >
            {(error || history.failed) && (
              <Text fontSize={13} color="$danger" role="alert">
                {t('askDuncit.errors.INTERNAL')}
              </Text>
            )}
            {shownTab === 'chats' ? (
              <AskHistoryChats
                items={history.items}
                loading={history.loading}
                hasMore={history.hasMore}
                activeId={activeId}
                search={search}
                onSearch={setSearch}
                onOpen={onOpenConversation}
                onDelete={setDeleting}
                onMore={history.loadMore}
              />
            ) : (
              <AskHistoryMemory
                facts={history.facts}
                onForget={(id) => fireAndForget(forget(id))}
              />
            )}
          </ScrollView>
        </YStack>
        <ConfirmDialog
          open={Boolean(deleting)}
          title={t('askDuncit.history.deleteTitle')}
          message={deleting?.title}
          confirmLabel={t('askDuncit.history.delete')}
          destructive
          onConfirm={() => fireAndForget(confirmDelete())}
          onCancel={() => setDeleting(null)}
        />
      </ModalThemeScope>
    </Modal>
  );
}
