import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '../i18n/useTranslation';

/** One tab a page adds beside the playlist: its name and what it shows. */
export interface LearningWatchTab {
  key: string;
  label: string;
  content: ReactNode;
}

const PREFIX = 'learning-watch';
/** The query key of this strip, so a page's own `?selectedtab=` strip is left alone. */
export const WATCH_TAB_PARAM = 'selectedtab_watch';

/** The tab strip under the player: the page's tabs, the open one in the URL (needs a router). */
export default function LearningWatchTabs({ tabs }: Readonly<{ tabs: readonly [LearningWatchTab, ...LearningWatchTab[]] }>) {
  const { t } = useTranslation();
  const items: DuncitTabItem<string>[] = tabs.map((tab) => ({ value: tab.key, label: tab.label, testId: `learning-tab-${tab.key}` }));
  const state = useTabParam<string>({ items, fallback: tabs[0].key, param: WATCH_TAB_PARAM });
  const open = tabs.find((tab) => tab.key === state.value);
  return (
    <Box data-testid="learning-watch-tabs">
      <DuncitTabs {...state} idPrefix={PREFIX} searchable={false} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile aria-label={t('learning.player.tabsLabel')} />
      <Box {...tabPanelProps(PREFIX, state.value)} sx={{ pt: 2 }}>
        {open?.content}
      </Box>
    </Box>
  );
}
