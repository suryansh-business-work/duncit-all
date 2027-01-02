import { useEffect, useMemo, useRef, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { podRowStatusOptions, type PodRowStatusFilter } from '@duncit/utils';

import { Field } from '@/components/Field';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { LoadMoreButton } from '@/components/club-admin/LoadMoreButton';
import { NewPodLauncher } from '@/components/club-admin/NewPodLauncher';
import { RowDivider } from '@/components/club-admin/NavRow';
import { ClubPodRow } from '@/components/club-admin/pods/ClubPodRow';
import { useClubPodSheets } from '@/components/club-admin/pods/useClubPodSheets';
import { ClubWhatsappLink } from '@/components/club-admin/whatsapp/ClubWhatsappLink';
import { ChipSelectField } from '@/components/create-pod';
import { SearchPill } from '@/components/pod-list/SearchPill';
import { useClubAdminPods } from '@/hooks/useClubAdminPods';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import type { RootStackParamList } from '@/navigation/types';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { RiseItem } from '@/animations/RiseItem';

/** The confirmation line: a delete just done, else what the editor did. */
function noticeText(kind: string | undefined, deleted: boolean, t: Translate): string | null {
  if (deleted) return t('clubAdmin.pods.podDeleted');
  if (kind === 'created') return t('clubAdmin.editor.podCreated');
  if (kind === 'updated') return t('clubAdmin.editor.podUpdated');
  if (kind === 'draft') return t('clubAdmin.editor.draftSaved');
  return null;
}

/**
 * One club's pods — the twin of mWeb's /clubs/:clubId/pods (rule 27): every
 * stage, narrowed by the shared status filter, each row opening the same
 * actions the MUI table's row menu offers. The editor returns here with a
 * `notice` param, which is also what tells the list to re-read itself.
 */
export function ClubPodsScreen() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { params } = useRoute<RouteProp<RootStackParamList, 'ClubPods'>>();
  const { clubId } = params;
  const [status, setStatus] = useState<PodRowStatusFilter>('');
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim());
  const [deleted, setDeleted] = useState(false);
  const pods = useClubAdminPods(clubId, status, search);
  const searchLabel = t('mweb.common.search');
  const sheets = useClubPodSheets({
    clubId,
    refetch: pods.refetch,
    onDeleted: () => setDeleted(true),
  });
  const statusOptions = useMemo(() => podRowStatusOptions(t), [t]);
  const notice = noticeText(params.notice, deleted, t);
  const empty = !pods.isLoading && !pods.hasError && pods.rows.length === 0;

  // A save in the editor lands back here with fresh params; the list it
  // changed re-reads itself rather than showing the row it had before.
  const refetchRef = useRef(pods.refetch);
  refetchRef.current = pods.refetch;
  useEffect(() => {
    if (params.notice) refetchRef.current();
  }, [params]);

  // The new-pod door sits where mWeb's page header puts it: at the top right.
  const newPod = <NewPodLauncher clubId={clubId} />;

  return (
    <StackScreen title={t('mweb.meta.clubPods.title')} testID="club-pods-screen" right={newPod}>
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack gap={20} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          {/* The club's WhatsApp, as the Partners club pods header links it. */}
          <ClubWhatsappLink clubId={clubId} />
          {/* Server-side, like mWeb's: a club with two hundred pods paged
              twenty at a time cannot be searched by filtering what is already
              on screen. Debounced so a keystroke is not a request. */}
          <Field label={searchLabel} testID="club-pods-search">
            <XStack>
              <SearchPill
                testID="field-club-pods-search"
                ariaLabel={searchLabel}
                placeholder=""
                value={query}
                onChangeText={setQuery}
              />
            </XStack>
          </Field>
          <ChipSelectField
            label={t('clubAdmin.pods.statusFilter')}
            options={statusOptions}
            value={status}
            onChange={(next) => setStatus(next as PodRowStatusFilter)}
            testID="club-pods-status"
          />
          {notice ? (
            <Text testID="club-pods-notice" fontSize={13} color="$success">
              {notice}
            </Text>
          ) : null}
          {sheets.deleteError ? (
            <Text role="alert" testID="club-pods-delete-error" fontSize={13} color="$danger">
              {sheets.deleteError}
            </Text>
          ) : null}
          {pods.isLoading ? (
            <Spinner
              role="progressbar"
              aria-label={t('mweb.a11y.loading')}
              testID="club-pods-loading"
              color="$primary"
            />
          ) : null}
          {pods.hasError ? (
            <LoadErrorNotice testID="club-pods-error" onRetry={pods.refetch} />
          ) : null}
          {empty ? (
            <Text testID="club-pods-empty" fontSize={14} color="$muted" textAlign="center">
              {t('clubAdmin.pods.noPods')}
            </Text>
          ) : null}
          {pods.rows.length > 0 ? (
            <SurfaceCard padding={0} overflow="hidden">
              {pods.rows.map((pod, index) => (
                <RiseItem key={pod.id} index={index}>
                  {index > 0 ? <RowDivider /> : null}
                  <ClubPodRow
                    pod={pod}
                    when={formatDateTime(pod.pod_date_time)}
                    testID={`club-pod-${pod.id}`}
                    onOpen={() => sheets.openPod(pod)}
                    onActions={() => sheets.openActions(pod)}
                  />
                </RiseItem>
              ))}
            </SurfaceCard>
          ) : null}
          {pods.hasMore ? (
            <LoadMoreButton
              testID="club-pods-more"
              busy={pods.isLoadingMore}
              onPress={pods.loadMore}
            />
          ) : null}
        </YStack>
      </RefreshScrollView>
      {sheets.sheets}
    </StackScreen>
  );
}
