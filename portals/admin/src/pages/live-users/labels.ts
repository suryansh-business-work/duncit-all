import type { ChipProps } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { chartSeriesColor } from '@duncit/ui';
import type { LiveUsersSignupPlatform } from '@duncit/gql-types';
import type { LiveLinkAccess, LiveLinkState, LiveUsersRange } from './documents';
import type { LiveStatus } from './useLiveDashboard';

/**
 * The board's words for the server's enums. Every key is written out
 * literally, once, because the localization gate finds keys by searching the
 * source.
 */

export const RANGE_LABEL: Record<LiveUsersRange, string> = {
  TODAY: 'admin.liveUsers.range.today',
  LAST_24_HOURS: 'admin.liveUsers.range.last24Hours',
  LAST_7_DAYS: 'admin.liveUsers.range.last7Days',
  LAST_30_DAYS: 'admin.liveUsers.range.last30Days',
  ALL_TIME: 'admin.liveUsers.range.allTime',
};

export const PLATFORM_LABEL: Record<LiveUsersSignupPlatform, string> = {
  ANDROID: 'admin.liveUsers.platform.android',
  IOS: 'admin.liveUsers.platform.ios',
  MWEB: 'admin.liveUsers.platform.mweb',
  OTHER: 'admin.liveUsers.platform.other',
  UNKNOWN: 'admin.liveUsers.platform.unknown',
};

export const STATUS_LOOK: Record<LiveStatus, { label: string; color: ChipProps['color'] }> = {
  LIVE: { label: 'admin.liveUsers.status.live', color: 'success' },
  RECONNECTING: { label: 'admin.liveUsers.status.reconnecting', color: 'warning' },
  POLLING: { label: 'admin.liveUsers.status.polling', color: 'info' },
  OFFLINE: { label: 'admin.liveUsers.status.offline', color: 'error' },
};

export const LINK_STATE_LOOK: Record<LiveLinkState, { label: string; color: ChipProps['color'] }> = {
  ACTIVE: { label: 'admin.liveUsers.share.state.active', color: 'success' },
  EXPIRED: { label: 'admin.liveUsers.share.state.expired', color: 'default' },
  REVOKED: { label: 'admin.liveUsers.share.state.revoked', color: 'error' },
};

export const ACCESS_COPY: Record<LiveLinkAccess, { label: string; hint: string }> = {
  SIGNED_IN: { label: 'admin.liveUsers.share.accessSignedIn', hint: 'admin.liveUsers.share.accessSignedInHint' },
  PASSWORD: { label: 'admin.liveUsers.share.accessPassword', hint: 'admin.liveUsers.share.accessPasswordHint' },
  PUBLIC: { label: 'admin.liveUsers.share.accessPublic', hint: 'admin.liveUsers.share.accessPublicHint' },
};

/** The three member platforms take the palette's three validated series; staff-made and unrecorded accounts stay grey. */
export function platformColor(theme: Theme, platform: LiveUsersSignupPlatform): string {
  if (platform === 'ANDROID') return chartSeriesColor(theme, 0);
  if (platform === 'IOS') return chartSeriesColor(theme, 1);
  if (platform === 'MWEB') return chartSeriesColor(theme, 2);
  return platform === 'OTHER' ? theme.palette.text.secondary : theme.palette.divider;
}
