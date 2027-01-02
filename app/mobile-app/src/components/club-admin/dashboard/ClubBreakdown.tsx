import { Fragment } from 'react';
import { Text, YStack } from 'tamagui';
import { clubAdminBreakdownFacts, type ClubAdminClubRow } from '@duncit/utils';

import { GroupLabel } from '@/components/GroupLabel';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { NavRow, RowDivider } from '../NavRow';

interface Props {
  clubs: readonly ClubAdminClubRow[];
  currency: string;
  /** Opens the club's pods. */
  onOpen: (clubId: string) => void;
}

/** The per-club breakdown — one tappable row per club inside one card: its
 * name over its figures. mWeb twin: DashboardClubBreakdown. */
export function ClubBreakdown({ clubs, currency, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();

  return (
    <YStack gap={12} testID="club-dashboard-clubs">
      <GroupLabel title={t('clubAdmin.dashboard.perClubBreakdown')} />
      <SurfaceCard padding={0} overflow="hidden">
        {clubs.length === 0 ? (
          <Text testID="club-dashboard-clubs-empty" padding={16} fontSize={14} color="$muted">
            {t('clubAdmin.dashboard.noClubs')}
          </Text>
        ) : null}
        {clubs.map((club, index) => (
          <Fragment key={club.club_id}>
            {index > 0 ? <RowDivider /> : null}
            <NavRow
              testID={`club-dashboard-club-${club.club_id}`}
              icon="groups"
              label={club.club_name}
              caption={clubAdminBreakdownFacts(club, currency, t)}
              captionTestID={`club-dashboard-club-${club.club_id}-facts`}
              onPress={() => onOpen(club.club_id)}
            />
          </Fragment>
        ))}
      </SurfaceCard>
    </YStack>
  );
}
