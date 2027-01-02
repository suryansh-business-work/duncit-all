import { Spinner, Text, XStack, YStack } from 'tamagui';

import { Field } from '@/components/Field';
import { SearchPill } from '@/components/pod-list/SearchPill';
import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { AdminClubsState } from '@/hooks/useClubAdminClubs';
import { useTranslation } from '@/hooks/useTranslation';
import { LoadErrorNotice } from '../LoadErrorNotice';
import { AdminClubRow } from './AdminClubRow';
import { RiseItem } from '@/animations/RiseItem';

interface Props {
  state: AdminClubsState;
  /** The search box's text and setter — held by the screen, because the hook
   * that fetches on it lives there too. */
  query: string;
  onQuery: (next: string) => void;
  onOpenPods: (clubId: string) => void;
  onEdit: (clubId: string) => void;
  onOpenHosts: (clubId: string) => void;
}

/** "Your clubs" — every club the admin runs, one card each, above Club
 * Studio's pods. */
export function YourClubsSection({
  state,
  query,
  onQuery,
  onOpenPods,
  onEdit,
  onOpenHosts,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const empty = !state.isLoading && !state.hasError && state.clubs.length === 0;
  const searchLabel = t('clubAdmin.clubs.search');

  return (
    <YStack gap={12} testID="club-studio-clubs">
      <SectionHeader title={t('mweb.clubStudio.yourClubs')} />
      {/* Server-side: the list is capped at fifty, so filtering what is already
          on screen would hide clubs past the cap from the admin who runs most. */}
      <Field label={searchLabel} testID="club-studio-clubs-search">
        <XStack>
          <SearchPill
            testID="field-club-studio-clubs-search"
            ariaLabel={searchLabel}
            placeholder=""
            value={query}
            onChangeText={onQuery}
          />
        </XStack>
      </Field>
      {state.isLoading ? (
        <SurfaceCard alignItems="center">
          <Spinner
            role="progressbar"
            aria-label={t('mweb.a11y.loading')}
            testID="club-studio-clubs-loading"
            color="$primary"
          />
        </SurfaceCard>
      ) : null}
      {state.hasError ? (
        <SurfaceCard>
          <LoadErrorNotice testID="club-studio-clubs-error" onRetry={state.refetch} />
        </SurfaceCard>
      ) : null}
      {empty ? (
        <SurfaceCard>
          <Text testID="club-studio-clubs-empty" fontSize={14} color="$muted">
            {t('mweb.clubStudio.noClubs')}
          </Text>
        </SurfaceCard>
      ) : null}
      {state.clubs.map((club, index) => (
        <RiseItem key={club.id} index={index}>
          <SurfaceCard padding={0}>
            <AdminClubRow
              club={club}
              testID={`club-studio-club-${club.id}`}
              onOpenPods={() => onOpenPods(club.id)}
              onEdit={() => onEdit(club.id)}
              onOpenHosts={() => onOpenHosts(club.id)}
            />
          </SurfaceCard>
        </RiseItem>
      ))}
    </YStack>
  );
}
