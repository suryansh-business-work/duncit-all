import { useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { TicketScanDialog } from '@/components/host-manage/ticket-scan';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import type { LiveRoleGroup } from '@/utils/live-roles';

import { HostScanDetails } from './HostScanDetails';
import { LiveEventDetail } from './LiveEventDetail';
import { LiveEventList } from './LiveEventList';
import { LiveSupportButton } from './LiveSupportButton';
import { LiveTicketBody } from './LiveTicketBody';
import { ROLE_META } from './liveRoleMeta';

interface Props {
  group: LiveRoleGroup;
  onClose: () => void;
  /** Reads the counts again, after a scan. */
  refetch: () => void;
}

/**
 * What a live card opens. One pod opens straight away; several are listed first.
 * The host's pod opens on the ticket scanner, everyone else's on a sheet.
 */
export function LiveRoleSheets({ group, onClose, refetch }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { role, pods } = group;
  const single = pods.length === 1;
  // Held by id from the start: a pod that ends must not be swapped for another under the reader.
  const [podId, setPodId] = useState(() => (single ? pods[0]!.pod_id : null));
  const pod = pods.find((p) => p.pod_id === podId);
  const label = t(ROLE_META[role].labelKey);

  // One identity per pod: the scanner starts over whenever its pod object changes.
  const id = pod?.pod_id;
  const title = pod?.title;
  const scanTarget = useMemo(
    () => (role === 'host' && id ? { id, pod_title: String(title) } : null),
    [role, id, title],
  );

  /** Every way out of a sheet closes it first, so it is not left over the next screen. */
  const leave = (go: () => void) => {
    onClose();
    go();
  };
  const support = () =>
    leave(() => navigation.navigate('SupportTickets', { podId: id, podTitle: title }));

  if (pod && scanTarget) {
    return (
      <TicketScanDialog
        pod={scanTarget}
        onClose={() => {
          onClose();
          refetch();
        }}
        onOpenProfile={(userId) => leave(() => navigation.navigate('PublicProfile', { userId }))}
        details={<HostScanDetails pod={pod} onSupport={support} />}
        onScanned={refetch}
      />
    );
  }

  const body = () => {
    if (!pod) return <LiveEventList role={role} pods={pods} onPick={setPodId} />;
    if (role === 'venue' || role === 'clubAdmin') return <LiveEventDetail role={role} pod={pod} />;
    return (
      <LiveTicketBody
        pod={pod}
        onSupport={support}
        onHistory={(membershipId) =>
          leave(() =>
            membershipId
              ? navigation.navigate('PodHistoryDetails', { membershipId })
              : navigation.navigate('PodHistory'),
          )
        }
      />
    );
  };

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="live-sheet"
      title={pod ? pod.title : label}
      subtitle={pod ? label : undefined}
      closeLabel={t('mweb.common.close')}
      footer={pod && role !== 'ticket' ? <LiveSupportButton onPress={support} /> : undefined}
    >
      <YStack gap={spacing.md}>
        {pod && !single ? (
          <XStack alignSelf="flex-start">
            <DuncitButton
              testID="live-back"
              label={t('mweb.liveRoles.allEvents')}
              variant="ghost"
              size="sm"
              icon={<MaterialIcons name="arrow-back" size={16} color={primary} />}
              onPress={() => setPodId(null)}
            />
          </XStack>
        ) : null}
        {body()}
      </YStack>
    </DuncitDialog>
  );
}
