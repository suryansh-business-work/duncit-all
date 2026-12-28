import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import {
  anyVenueCameraOn,
  liveDeskOn,
  VENUE_SMART_FLAGS,
  type VenueSmartFlagKey,
} from '@duncit/utils';

type IsOn = (flag: VenueSmartFlagKey) => boolean;

/** Where a More row goes: a Venue Smart screen, or one of the tabs More holds. */
export type MoreTarget =
  | {
      stack:
        | 'VenueSmartLiveDesk'
        | 'VenueSmartCameras'
        | 'VenueSmartDevices'
        | 'VenueSmartInsights'
        | 'VenueSmartReputation'
        | 'VenueSmartPosSettings'
        | 'VenuePlans';
    }
  | { tab: 'StudioTab' | 'AccountTab' };

export interface MoreRow {
  key: string;
  labelKey: string;
  hintKey: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  target: MoreTarget;
  shown: (isOn: IsOn) => boolean;
  /** Needs the owner's account: a paired venue device has none. */
  ownerOnly?: boolean;
}

const always = () => true;

/** More's rows, top to bottom: the switched-on Venue Smart settings, then the plan, Venue Studio and the account. */
export const MORE_ROWS: readonly MoreRow[] = [
  {
    key: 'live-desk',
    labelKey: 'mweb.studioOptions.smartLiveDesk',
    hintKey: 'mweb.studioOptions.smartLiveDeskHint',
    icon: 'monitor',
    target: { stack: 'VenueSmartLiveDesk' },
    shown: liveDeskOn,
  },
  {
    key: 'cameras',
    labelKey: 'venueSmart.more.cameras',
    hintKey: 'venueSmart.more.camerasHint',
    icon: 'videocam',
    target: { stack: 'VenueSmartCameras' },
    shown: anyVenueCameraOn,
  },
  {
    key: 'devices',
    labelKey: 'venueSmart.more.devices',
    hintKey: 'venueSmart.more.devicesHint',
    icon: 'devices',
    target: { stack: 'VenueSmartDevices' },
    shown: (isOn) => isOn(VENUE_SMART_FLAGS.DEVICES),
  },
  {
    key: 'insights',
    labelKey: 'venueSmart.more.insights',
    hintKey: 'venueSmart.more.insightsHint',
    icon: 'insights',
    target: { stack: 'VenueSmartInsights' },
    shown: (isOn) => isOn(VENUE_SMART_FLAGS.REPORTS),
  },
  {
    key: 'reputation',
    labelKey: 'venueReputation.title',
    hintKey: 'venueReputation.hint',
    icon: 'reviews',
    target: { stack: 'VenueSmartReputation' },
    shown: (isOn) => isOn(VENUE_SMART_FLAGS.REPUTATION),
  },
  {
    key: 'pos-settings',
    labelKey: 'venueSmart.more.posSettings',
    hintKey: 'venueSmart.more.posSettingsHint',
    icon: 'tune',
    target: { stack: 'VenueSmartPosSettings' },
    shown: (isOn) => isOn(VENUE_SMART_FLAGS.POS),
  },
  {
    key: 'plans',
    labelKey: 'mweb.studioOptions.venuePlans',
    hintKey: 'mweb.studioOptions.venuePlansHint',
    icon: 'workspace-premium',
    target: { stack: 'VenuePlans' },
    shown: always,
    ownerOnly: true,
  },
  {
    key: 'studio',
    labelKey: 'venueSmart.more.studio',
    hintKey: 'venueSmart.more.studioHint',
    icon: 'apps',
    target: { tab: 'StudioTab' },
    shown: always,
    ownerOnly: true,
  },
  {
    key: 'account',
    labelKey: 'venueSmart.more.account',
    hintKey: 'venueSmart.more.accountHint',
    icon: 'person-outline',
    target: { tab: 'AccountTab' },
    shown: always,
    ownerOnly: true,
  },
];

/**
 * The rows to show while these features are on. A paired venue device has no
 * account, so it gets the Venue Smart settings only: no Plans, no Studio, no Account.
 */
export const moreRowsFor = (isOn: IsOn, device = false): readonly MoreRow[] =>
  MORE_ROWS.filter((row) => row.shown(isOn) && !(device && row.ownerOnly));
