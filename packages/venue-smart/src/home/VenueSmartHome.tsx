import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import CleaningServicesIcon from '@mui/icons-material/CleaningServices';
import InsightsIcon from '@mui/icons-material/Insights';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import RestaurantMenuIcon from '@mui/icons-material/RestaurantMenu';
import ReviewsIcon from '@mui/icons-material/Reviews';
import VideocamIcon from '@mui/icons-material/Videocam';
import { anyVenueCameraOn, VENUE_SMART_FLAGS } from '@duncit/utils';
import type { LevelFns } from '@duncit/logs';
import { useFloorCopy } from '../common/copy';
import { useSmartFlags, type SmartFlags } from '../common/flags';
import { SmartHost, useReread } from '../common/host';
import LoadState from '../common/LoadState';
import { WEB_SMART_HOME, type SmartHomeData } from './home.documents';
import { HomeCard, HomeRow } from './HomeCard';
import LiveNow, { HOME_REFRESH_MS } from './LiveNow';
import SalesToday from './SalesToday';

/** The Studio pages the home opens, by their catalogue route. */
export type SmartHomeRoute = 'VenueFoodMenu' | 'VenueSmartKitchen' | 'VenueSmartFloor' | 'VenueSmartCameras' | 'VenueSmartInsights' | 'VenueSmartReputation';

type Open = (route: SmartHomeRoute) => void;

/** Needs attention: orders in progress and tables to clean, only while there is something to do. */
function Attention({ data, onOpen }: Readonly<{ data: SmartHomeData; onOpen: Open }>) {
  const { t } = useFloorCopy();
  const counts = data.venueOrdersBoard?.counts;
  const orders = counts ? counts.active + counts.ready : 0;
  const cleaning = data.venueTables?.counts.cleaning ?? 0;
  if (orders + cleaning === 0) return null;
  const line = (name: string, count: number) => t('venueSmart.home.attentionItem', { vars: { name: t(name), count } });
  return (
    <HomeCard title={t('venueSmart.home.attention')} testId="venue-smart-home-attention">
      {orders > 0 ? <HomeRow icon={<ReceiptLongIcon />} testId="venue-smart-home-orders" text={line('venueSmart.home.ordersWaiting', orders)} onOpen={() => onOpen('VenueSmartKitchen')} /> : null}
      {cleaning > 0 ? <HomeRow icon={<CleaningServicesIcon />} testId="venue-smart-home-cleaning" text={line('venueSmart.home.tablesToClean', cleaning)} onOpen={() => onOpen('VenueSmartFloor')} /> : null}
    </HomeCard>
  );
}

function CamerasOnline({ data, onOpen }: Readonly<{ data: SmartHomeData; onOpen: Open }>) {
  const { t } = useFloorCopy();
  const sources = data.venueCameraSources?.sources ?? [];
  if (sources.length === 0) return null;
  const online = sources.filter((camera) => camera.status === 'ONLINE').length;
  return (
    <HomeCard testId="venue-smart-home-cameras-card">
      <HomeRow icon={<VideocamIcon />} testId="venue-smart-home-cameras-online" text={t('venueSmart.home.camerasOnline', { vars: { online, total: sources.length } })} onOpen={() => onOpen('VenueSmartCameras')} />
    </HomeCard>
  );
}

/** Quick links, each only while its feature is on. Nothing when none is. */
function Shortcuts({ isOn, onOpen }: Readonly<{ isOn: SmartFlags['isOn']; onOpen: Open }>) {
  const { t } = useFloorCopy();
  const links: { key: string; labelKey: string; icon: ReactNode; route: SmartHomeRoute; on: boolean }[] = [
    { key: 'menu', labelKey: 'venueSmart.home.menu', icon: <RestaurantMenuIcon />, route: 'VenueFoodMenu', on: isOn(VENUE_SMART_FLAGS.POS) },
    { key: 'tableQr', labelKey: 'venueSmart.home.tableQr', icon: <QrCode2Icon />, route: 'VenueSmartFloor', on: isOn(VENUE_SMART_FLAGS.TABLES) && isOn(VENUE_SMART_FLAGS.TABLE_QR) },
    { key: 'cameras', labelKey: 'venueSmart.home.cameras', icon: <VideocamIcon />, route: 'VenueSmartCameras', on: anyVenueCameraOn(isOn) },
    { key: 'reports', labelKey: 'venueSmart.home.reports', icon: <InsightsIcon />, route: 'VenueSmartInsights', on: isOn(VENUE_SMART_FLAGS.REPORTS) },
    { key: 'reputation', labelKey: 'venueReputation.title', icon: <ReviewsIcon />, route: 'VenueSmartReputation', on: isOn(VENUE_SMART_FLAGS.REPUTATION) },
  ];
  const shown = links.filter((link) => link.on);
  if (shown.length === 0) return null;
  return (
    <HomeCard title={t('venueSmart.home.shortcuts')} testId="venue-smart-home-shortcuts">
      {shown.map((link) => (
        <HomeRow key={link.key} icon={link.icon} testId={`venue-smart-home-${link.key}`} text={t(link.labelKey)} onOpen={() => onOpen(link.route)} />
      ))}
    </HomeCard>
  );
}

function Home({ venueId, onOpen }: Readonly<{ venueId: string; onOpen: Open }>) {
  const { isOn } = useSmartFlags();
  const reread = useReread();
  const sales = isOn(VENUE_SMART_FLAGS.REPORTS);
  const orders = isOn(VENUE_SMART_FLAGS.KITCHEN_ORDERS);
  const tables = isOn(VENUE_SMART_FLAGS.TABLES);
  const cameras = anyVenueCameraOn(isOn);
  const asks = sales || orders || tables || cameras;
  const { data, error, refetch } = useQuery(WEB_SMART_HOME, {
    variables: { venue_id: venueId, sales, orders, tables, cameras },
    skip: !asks,
    fetchPolicy: 'cache-and-network',
    pollInterval: HOME_REFRESH_MS,
  });
  return (
    <Stack spacing={2} sx={{ '&:empty': { display: 'none' } }}>
      {asks ? (
        <LoadState loading={!data} error={data ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'home')} testId="venue-smart-home">
          {data?.venueTodaySummary ? <SalesToday sales={data.venueTodaySummary} /> : null}
          {data ? <Attention data={data} onOpen={onOpen} /> : null}
        </LoadState>
      ) : null}
      <LiveNow venueId={venueId} isOn={isOn} />
      {data ? <CamerasOnline data={data} onOpen={onOpen} /> : null}
      <Shortcuts isOn={isOn} onOpen={onOpen} />
    </Stack>
  );
}

export interface VenueSmartHomeProps {
  venueId: string;
  logger: LevelFns;
  /** Opens a Studio page; the host owns the routes and its email gate. */
  onOpen: Open;
}

/**
 * Venue Smart on the Venue Studio home, for the picked venue: today's sales
 * against yesterday, what needs doing, who is inside now, the cameras online
 * and quick links. Each part shows only while its feature is on, so with Venue
 * Smart off the home is as it was. Native twin: venueSmart/home/VenueSmartHome.
 */
export default function VenueSmartHome({ venueId, logger, onOpen }: Readonly<VenueSmartHomeProps>) {
  return (
    <SmartHost logger={logger}>
      <Home key={venueId} venueId={venueId} onOpen={onOpen} />
    </SmartHost>
  );
}
