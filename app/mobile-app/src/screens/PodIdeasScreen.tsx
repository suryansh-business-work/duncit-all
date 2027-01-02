import { useMemo, useState } from 'react';
import { Share } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { SearchPill } from '@/components/pod-list/SearchPill';
import { StackScreen } from '@/components/StackScreen';
import {
  CategoryCascadeField,
  EMPTY_CATEGORY_SCOPE,
  IdeaComposerSheet,
  IdeaDeleteConfirm,
  IdeaDetailsSheet,
  IdeasList,
  IdeaStatusFilter,
  ideaMatchesStatus,
  type IdeaStatusFilterValue,
  type CategoryScope,
} from '@/components/pod-ideas';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { usePodIdeas, type PodIdea } from '@/hooks/usePodIdeas';
import { useThemeColors } from '@/hooks/useThemeColors';
import { ideaMatchesScope } from '@/utils/idea-category';
import { shareUrl } from '@/services/share-link';
import { POD_WEB_BASE } from '@/utils/pod-format';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Pod Ideas board — searchable community ideas with submit, like, share and a
 * comment thread. RN port of mWeb's PodIdeasPage. */
export function PodIdeasScreen() {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const barRoom = useMeasuredHeight();
  const [search, setSearch] = useState('');
  const [filterScope, setFilterScope] = useState<CategoryScope>(EMPTY_CATEGORY_SCOPE);
  const [statusFilter, setStatusFilter] = useState<IdeaStatusFilterValue>('ALL');
  const [composerOpen, setComposerOpen] = useState(false);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const {
    ideas,
    myIdeas,
    myId,
    hasData,
    isLoading,
    refetch,
    create,
    toggleLike,
    share,
    deleteIdea,
  } = usePodIdeas(search);

  const visibleIdeas = useMemo(
    () => ideas.filter((i) => ideaMatchesScope(i, filterScope)),
    [ideas, filterScope],
  );
  // The status filter applies to YOUR submissions only: the public feed is
  // approved by definition, so filtering it by moderation state would just
  // empty the screen on Rejected/Pending.
  const visibleMyIdeas = useMemo(
    () =>
      myIdeas.filter((i) => ideaMatchesScope(i, filterScope) && ideaMatchesStatus(i, statusFilter)),
    [myIdeas, filterScope, statusFilter],
  );

  const onShareIdea = async (idea: PodIdea) => {
    // Carries the tracked link mWeb's share already did (rule 27), so an idea
    // passed on brings its visitors back attributed.
    const url = await shareUrl('POD_IDEA', idea.id, `${POD_WEB_BASE}/pod-ideas?id=${idea.id}`);
    try {
      await Share.share({
        message: `${idea.title}\n\n${idea.description}\n${url}`,
        title: idea.title,
      });
      await share(idea.id);
    } catch {
      /* user cancelled the share sheet */
    }
  };

  const performDelete = async () => {
    /* istanbul ignore next -- the confirm dialog only opens with an id set */
    if (!confirmDeleteId) return;
    setDeleting(true);
    try {
      await deleteIdea(confirmDeleteId);
      setConfirmDeleteId(null);
    } catch {
      /* keep the confirm open so the user can retry */
    } finally {
      setDeleting(false);
    }
  };

  return (
    <StackScreen title={t('mweb.podIdeas.podIdeas')} testID="pod-ideas-screen">
      <XStack marginHorizontal={spacing.screen} marginTop={4}>
        <SearchPill
          testID="pod-ideas-search"
          ariaLabel={t('mweb.podIdeas.searchPodIdeas')}
          value={search}
          onChangeText={setSearch}
          placeholder={t('mweb.podIdeas.searchIdeas')}
        />
      </XStack>

      <RefreshScrollView
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingTop: 12,
          paddingBottom: 32 + barRoom.height,
        }}
      >
        {/* The two filter groups and the list are one stack with a real gap:
            as siblings they sat flush, which is why the chips ran straight into
            "Your submissions" with no breathing room. */}
        <YStack gap={16}>
          <CategoryCascadeField
            value={filterScope}
            onChange={setFilterScope}
            allowAll
            idPrefix="idea-filter-cat"
          />
          <IdeaStatusFilter value={statusFilter} onChange={setStatusFilter} />
        </YStack>
        {/* The list needs its own separation from the filters above it —
            without this the first card butts against the chip row. */}
        <YStack height={20} />
        <IdeasList
          isLoading={isLoading}
          hasData={hasData}
          ideas={visibleIdeas}
          myIdeas={visibleMyIdeas}
          myId={myId}
          onOpen={setDetailsId}
          onLike={toggleLike}
          onShare={onShareIdea}
          onDelete={setConfirmDeleteId}
        />
      </RefreshScrollView>

      <PinnedBottomBar testID="pod-ideas-share-bar" onLayout={barRoom.onLayout}>
        <YStack flex={1}>
          <DuncitButton
            testID="pod-ideas-add"
            label={t('mweb.podIdeas.shareAnIdea')}
            size="lg"
            fullWidth
            icon={<MaterialIcons name="add" size={18} color={onPrimary} />}
            onPress={() => setComposerOpen(true)}
          />
        </YStack>
      </PinnedBottomBar>

      <IdeaComposerSheet
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onSubmit={create}
      />

      {detailsId ? (
        <IdeaDetailsSheet
          id={detailsId}
          myId={myId}
          onClose={() => setDetailsId(null)}
          onChanged={refetch}
        />
      ) : null}

      <IdeaDeleteConfirm
        open={!!confirmDeleteId}
        busy={deleting}
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={performDelete}
      />
    </StackScreen>
  );
}
