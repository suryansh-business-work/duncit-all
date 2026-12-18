import type { ComponentType } from 'react';
import VenuePlansPage from './VenuePlansPage';
import { VenueSmartKitchenPage, VenueSmartPosPage, VenueSmartPosSettingsPage } from './counterPages';
import {
  VenueSmartCameraPage,
  VenueSmartCamerasPage,
  VenueSmartDevicesPage,
  VenueSmartInsightsPage,
  VenueSmartTablePage,
  VenueSmartTablesPage,
} from './floorPages';

/** The Venue Smart pages mWeb draws — the Studio catalogue's `smart` group, plus one table's and one camera's own page, and the plans. */
export type VenueSmartTool = 'plans' | 'pos' | 'kitchen' | 'pos-settings' | 'tables' | 'table' | 'devices' | 'cameras' | 'camera' | 'insights';

const PAGES: Readonly<Record<VenueSmartTool, ComponentType>> = {
  plans: VenuePlansPage,
  pos: VenueSmartPosPage,
  kitchen: VenueSmartKitchenPage,
  'pos-settings': VenueSmartPosSettingsPage,
  tables: VenueSmartTablesPage,
  table: VenueSmartTablePage,
  devices: VenueSmartDevicesPage,
  cameras: VenueSmartCamerasPage,
  camera: VenueSmartCameraPage,
  insights: VenueSmartInsightsPage,
};

/**
 * Venue Options → Venue Smart: the counter POS, kitchen board, POS settings,
 * tables, devices, cameras and insights for the selected venue — the same
 * tools the Partners console mounts (@duncit/venue-smart). Each tool gates its
 * own Venue Smart flag, so a switched-off feature shows its off state.
 */
export default function VenueSmartPage({ tool }: Readonly<{ tool: VenueSmartTool }>) {
  const Page = PAGES[tool];
  return <Page />;
}
