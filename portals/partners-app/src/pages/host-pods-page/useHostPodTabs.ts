import { useQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';
import { useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { HOST_POD_TABS, hostPodTab, type HostPodPage } from '@duncit/utils';
import { PARTNER_HOST_POD_COUNTS } from '../pods-page/queries';

type Counts = Partial<Record<string, { total: number } | null>>;

/**
 * A Host Studio pod page's tabs (@duncit/utils HOST_POD_TABS), selected by the
 * URL, each labelled with its server count — the same counts mWeb and native
 * show for the same account.
 */
export function useHostPodTabs(page: HostPodPage) {
  const { t } = useTranslation();
  const tabs = HOST_POD_TABS[page];
  const counts = useQuery<Counts>(PARTNER_HOST_POD_COUNTS, { fetchPolicy: 'cache-and-network' });
  const items: DuncitTabItem<string>[] = tabs.map((tab) => {
    const total = counts.data?.[tab.key]?.total;
    const label = t(tab.labelKey);
    return { value: tab.key, label: typeof total === 'number' ? `${label} (${total})` : label, testId: `host-pods-tab-${tab.key}` };
  });
  const state = useTabParam({ items, fallback: tabs[0].key });
  return { tab: hostPodTab(page, state.value), items, state, showTabs: tabs.length > 1, refetchCounts: counts.refetch };
}
