import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { formatCount } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import type { AdminClubRow as AdminClubRowData } from '@/hooks/useClubAdminClubs';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { MetricCell } from '../MetricCell';

const COVER_STYLE = { width: 56, height: 56, borderRadius: radii.xs } as const;

interface Props {
  club: AdminClubRowData;
  testID: string;
  onOpenPods: () => void;
  onEdit: () => void;
  /** Opens everyone who hosts the club's pods (the console's "Hosts" button). */
  onOpenHosts: () => void;
}

/** One club the admin runs, as a row of the clubs card — cover, name,
 * category, locality, the figures, and the three doors: its pods, its page
 * and its hosts. */
export function AdminClubRow({ club, testID, onOpenPods, onEdit, onOpenHosts }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent, onPrimary, color: ink } = useThemeColors();
  const category = [club.super_category, club.category].filter(Boolean).join(' › ');
  const line = [category, club.locality].filter(Boolean).join(' · ');
  const verified = club.is_verified
    ? t('clubAdmin.clubs.verified')
    : t('clubAdmin.clubs.unverified');

  return (
    <YStack testID={testID} gap={12} padding={16}>
      <XStack alignItems="center" gap={12}>
        {club.cover_image_url ? (
          <AppImage source={{ uri: club.cover_image_url }} style={COVER_STYLE} />
        ) : (
          <YStack
            width={56}
            height={56}
            borderRadius={radii.xs}
            alignItems="center"
            justifyContent="center"
            backgroundColor="$soft"
          >
            <MaterialIcons name="groups" size={26} color={accent} />
          </YStack>
        )}
        <YStack flex={1} gap={2}>
          <Text fontSize={16} fontWeight="600" color="$color" numberOfLines={1}>
            {club.club_name}
          </Text>
          {line ? (
            <Text fontSize={12} color="$muted" numberOfLines={1}>
              {line}
            </Text>
          ) : null}
          <Text
            testID={`${testID}-verified`}
            fontSize={12}
            fontWeight="600"
            color={club.is_verified ? '$success' : '$muted'}
          >
            {verified}
          </Text>
        </YStack>
      </XStack>
      <XStack gap={10}>
        <MetricCell
          testID={`${testID}-followers`}
          label={t('clubAdmin.clubs.followers')}
          value={formatCount(club.followers_count)}
        />
        <MetricCell
          testID={`${testID}-pods`}
          label={t('clubAdmin.clubs.pods')}
          value={formatCount(club.total_pods)}
        />
        <MetricCell
          testID={`${testID}-upcoming`}
          label={t('clubAdmin.clubs.upcoming')}
          value={formatCount(club.upcoming_pods)}
        />
        <MetricCell
          testID={`${testID}-venues`}
          label={t('clubAdmin.clubs.venues')}
          value={formatCount(club.matched_venues_count)}
        />
      </XStack>
      <XStack gap={8}>
        <YStack flex={1}>
          <DuncitButton
            testID={`${testID}-open-pods`}
            label={t('mweb.clubStudio.openPods')}
            onPress={onOpenPods}
            size="sm"
            fullWidth
            icon={<MaterialIcons name="event-note" size={16} color={onPrimary} />}
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            testID={`${testID}-edit`}
            label={t('mweb.clubStudio.editClub')}
            onPress={onEdit}
            variant="outline"
            tone="neutral"
            size="sm"
            fullWidth
            icon={<MaterialIcons name="edit" size={16} color={ink} />}
          />
        </YStack>
      </XStack>
      <DuncitButton
        testID={`${testID}-hosts`}
        label={t('clubAdmin.hosts.hostsAction')}
        onPress={onOpenHosts}
        variant="outline"
        tone="neutral"
        size="sm"
        fullWidth
        icon={<MaterialIcons name="people-alt" size={16} color={ink} />}
      />
    </YStack>
  );
}
