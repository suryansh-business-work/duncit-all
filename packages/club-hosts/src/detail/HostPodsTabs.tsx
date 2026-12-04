import { useMemo, type ReactNode } from 'react';
import { Box, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { useTranslation } from '../i18n/useTranslation';

export type HostPodsTab = 'upcoming' | 'past';
export type HostPodsLifecycle = 'UPCOMING' | 'COMPLETED';

const TAB_PREFIX = 'club-host-pods';
/** Which tab is open lives in the URL (?tab=upcoming|past), so a link opens the right one. */
const TAB_URL_PARAM = 'tab';
export const HOST_PODS_LIFECYCLE: Record<HostPodsTab, HostPodsLifecycle> = { upcoming: 'UPCOMING', past: 'COMPLETED' };

/** The filter that pins the club's pods table to one host — the same on every surface. */
export const hostPodsFilter = (hostId: string) => ({ field: 'host_user_id', op: 'eq' as const, value: hostId });

/** What a surface's pods list gets for the open tab. */
export interface HostPodsListProps {
  tab: HostPodsTab;
  lifecycle: HostPodsLifecycle;
  emptyText: string;
}

interface Props {
  /** Draws the open tab's pods: the Partners console's PodsTable, mWeb's card list. */
  renderPods: (props: HostPodsListProps) => ReactNode;
}

/**
 * The host's pods in this club, Upcoming and Past. Both tabs ride the club's
 * own pods table (clubAdminPodsTable, club-scoped on the server) pinned to this
 * host and narrowed to one lifecycle bucket; each surface draws the rows its
 * own way through `renderPods`.
 */
export default function HostPodsTabs({ renderPods }: Readonly<Props>) {
  const { t } = useTranslation();
  const items = useMemo(
    () => [
      { value: 'upcoming' as const, label: t('clubAdmin.hosts.tabUpcoming'), testId: 'club-host-tab-upcoming' },
      { value: 'past' as const, label: t('clubAdmin.hosts.tabPast'), testId: 'club-host-tab-past' },
    ],
    [t],
  );
  const tabs = useTabParam<HostPodsTab>({ items, fallback: 'upcoming', param: TAB_URL_PARAM });
  const emptyText = tabs.value === 'upcoming' ? t('clubAdmin.hosts.noUpcoming') : t('clubAdmin.hosts.noPast');

  return (
    <Stack spacing={1.5}>
      <DuncitTabs {...tabs} idPrefix={TAB_PREFIX} aria-label={t('clubAdmin.clubs.pods')} searchable={false} />
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        {renderPods({ tab: tabs.value, lifecycle: HOST_PODS_LIFECYCLE[tabs.value], emptyText })}
      </Box>
    </Stack>
  );
}
