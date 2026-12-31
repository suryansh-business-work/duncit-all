import { OrdersTab, PosTab, TablesTab } from '@/studio/screens/VenueSmartTabs';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';

/** Venue Smart's shared tabs in Venue Studio's frame (the venue picker, or a paired device's venue, and the bell). */
export function PosTabScreen() {
  return (
    <StudioTabScreen testID="venue-smart-pos-screen">
      <PosTab />
    </StudioTabScreen>
  );
}

export function OrdersTabScreen() {
  return (
    <StudioTabScreen testID="venue-smart-orders-screen">
      <OrdersTab />
    </StudioTabScreen>
  );
}

export function TablesTabScreen() {
  return (
    <StudioTabScreen testID="venue-smart-tables-screen">
      <TablesTab />
    </StudioTabScreen>
  );
}
