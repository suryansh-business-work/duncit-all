import type { ReactNode } from 'react';
import { Box, Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { DuncitTabs, useTabParam } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';

export interface PageTab<V extends string> {
  /** The slug the URL carries, so a link never follows the label. */
  value: V;
  labelKey: string;
}

interface Props<V extends string> {
  title: string;
  subtitle: string;
  tabs: readonly PageTab<V>[];
  fallback: V;
  /** The selected tab's content. */
  children: (tab: V) => ReactNode;
}

/** A console page whose sections are URL-selected tabs (`?selectedtab=`). */
export default function TabbedPage<V extends string>({ title, subtitle, tabs, fallback, children }: Readonly<Props<V>>) {
  const { t } = useTranslation();
  const strip = useTabParam<V>({ items: tabs.map((tab) => ({ value: tab.value, label: t(tab.labelKey) })), fallback });
  return (
    <Stack spacing={3}>
      <PageHeader title={title} subtitle={subtitle} />
      <Box sx={{ minWidth: 0 }}>
        <DuncitTabs {...strip} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile sx={{ borderBottom: 1, borderColor: 'divider' }} />
        <Box key={strip.value} sx={{ pt: 2 }}>
          {children(strip.value)}
        </Box>
      </Box>
    </Stack>
  );
}
