import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from 'tamagui';
import { anyVenueCameraOn, VENUE_SMART_FLAGS } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useStudioEmailGate } from '@/hooks/useStudioEmailGate';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { LoadStates } from '../devices/LoadStates';
import { VenueSmartLiveCard } from '../insights/VenueSmartLiveCard';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { HomeRow } from './HomeRow';
import { SalesTodayCard } from './SalesTodayCard';
import { useVenueSmartHome, type VenueSmartHomeView } from './useVenueSmartHome';

/** The screens the home opens. None takes a parameter. */
type HomeRoute =
  | 'VenueFoodMenu'
  | 'VenueSmartKitchen'
  | 'VenueSmartFloor'
  | 'VenueSmartCameras'
  | 'VenueSmartInsights'
  | 'VenueSmartReputation';

interface OpenProps {
  open: (route: HomeRoute) => void;
}

/** Needs attention: orders in progress and tables to clean, only while there is something to do. */
function HomeAttention({ view, open }: Readonly<OpenProps & { view: VenueSmartHomeView }>) {
  const { t } = useTranslation();
  const { ordersWaiting, tablesToClean } = view;
  if (ordersWaiting + tablesToClean === 0) return null;
  const line = (name: string, count: number) =>
    t('venueSmart.home.attentionItem', { vars: { name: t(name), count } });
  return (
    <SurfaceCard testID="venue-smart-home-attention" gap={4}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmart.home.attention')}
      </Text>
      {ordersWaiting > 0 ? (
        <HomeRow
          icon="receipt-long"
          testID="venue-smart-home-orders"
          text={line('venueSmart.home.ordersWaiting', ordersWaiting)}
          onPress={() => open('VenueSmartKitchen')}
        />
      ) : null}
      {tablesToClean > 0 ? (
        <HomeRow
          icon="cleaning-services"
          testID="venue-smart-home-cleaning"
          text={line('venueSmart.home.tablesToClean', tablesToClean)}
          onPress={() => open('VenueSmartFloor')}
        />
      ) : null}
    </SurfaceCard>
  );
}

/** Quick links, each only while its feature is on. Nothing when none is. */
function HomeShortcuts({ open }: Readonly<OpenProps>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const links = [
    {
      key: 'menu',
      labelKey: 'venueSmart.home.menu',
      icon: 'restaurant-menu',
      route: 'VenueFoodMenu',
      on: isOn(VENUE_SMART_FLAGS.POS),
    },
    {
      key: 'tableQr',
      labelKey: 'venueSmart.home.tableQr',
      icon: 'qr-code-2',
      route: 'VenueSmartFloor',
      on: isOn(VENUE_SMART_FLAGS.TABLES) && isOn(VENUE_SMART_FLAGS.TABLE_QR),
    },
    {
      key: 'cameras',
      labelKey: 'venueSmart.home.cameras',
      icon: 'videocam',
      route: 'VenueSmartCameras',
      on: anyVenueCameraOn(isOn),
    },
    {
      key: 'reports',
      labelKey: 'venueSmart.home.reports',
      icon: 'insights',
      route: 'VenueSmartInsights',
      on: isOn(VENUE_SMART_FLAGS.REPORTS),
    },
    {
      key: 'reputation',
      labelKey: 'venueReputation.title',
      icon: 'reviews',
      route: 'VenueSmartReputation',
      on: isOn(VENUE_SMART_FLAGS.REPUTATION),
    },
  ] as const;
  const shown = links.filter((link) => link.on);
  if (shown.length === 0) return null;
  return (
    <SurfaceCard testID="venue-smart-home-shortcuts" gap={4}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmart.home.shortcuts')}
      </Text>
      {shown.map((link) => (
        <HomeRow
          key={link.key}
          icon={link.icon}
          testID={`venue-smart-home-${link.key}`}
          text={t(link.labelKey)}
          onPress={() => open(link.route)}
        />
      ))}
    </SurfaceCard>
  );
}

function HomeCards({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const emailGate = useStudioEmailGate();
  const home = useVenueSmartHome(venueId);
  // The same "verify your email first" gate as every other option on the home.
  const open = (route: HomeRoute) => emailGate.guard('VENUE', () => navigation.navigate(route));
  const view = home.data;
  return (
    <>
      <LoadStates state={home} testID="venue-smart-home">
        {view?.sales ? <SalesTodayCard sales={view.sales} /> : null}
        {view ? <HomeAttention view={view} open={open} /> : null}
      </LoadStates>
      <VenueSmartLiveCard venueId={venueId} />
      {view?.cameras ? (
        <SurfaceCard>
          <HomeRow
            icon="videocam"
            testID="venue-smart-home-cameras-online"
            text={t('venueSmart.home.camerasOnline', { vars: view.cameras })}
            onPress={() => open('VenueSmartCameras')}
          />
        </SurfaceCard>
      ) : null}
      <HomeShortcuts open={open} />
      {emailGate.dialog}
    </>
  );
}

/**
 * Venue Smart on the Venue Studio home, for the picked venue: today's sales
 * against yesterday, what needs doing, who is inside now, the cameras online
 * and quick links. Each part shows only while its feature is on, so with Venue
 * Smart off the home is as it was. Nothing without a venue.
 */
export function VenueSmartHome({ venueId }: Readonly<{ venueId: string | null }>) {
  if (!venueId) return null;
  return <HomeCards key={venueId} venueId={venueId} />;
}
