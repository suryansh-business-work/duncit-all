import type { ReactNode } from 'react';
import { Alert, Box, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { createLogger } from '@duncit/logs';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { DuncitErrorBoundary, Loader, PageHeader } from '@duncit/ui';
import { useClickstreamAccess, type ClickstreamAccess, type ClickstreamPermission } from './access';
import QueryState from './QueryState';

/** One page's heading, subtitle and standing note, as translation keys. */
export interface ClickstreamCopy {
  title: string;
  subtitle: string;
  note: string;
}

export interface ClickstreamTab {
  value: string;
  /** Translation key. */
  label: string;
  /** Shown when the person holds ANY of these; always shown when left out. */
  permissions?: readonly ClickstreamPermission[];
  render: (access: ClickstreamAccess) => ReactNode;
}

interface Props {
  copy: ClickstreamCopy;
  tabs: readonly ClickstreamTab[];
  /** The tab strip's id prefix and the page's test id. */
  id: string;
  actions?: ReactNode;
}

const logger = createLogger('portal');

const allowed = (tab: ClickstreamTab, access: ClickstreamAccess) =>
  !tab.permissions || tab.permissions.some((permission) => access.can(permission));

/**
 * The frame every Clickstream & Behaviour page shares: heading, note, the tabs
 * the person may open (selection in `?selectedtab=`), and the open tab inside
 * its own error boundary, so one failing tab never takes the page down.
 */
export default function ClickstreamPage({ copy, tabs, id, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const access = useClickstreamAccess();
  const visible = access.loading ? [] : tabs.filter((tab) => allowed(tab, access));
  const strip = useTabParam<string>({
    items: visible.map((tab) => ({ value: tab.value, label: t(tab.label), testId: `${id}-tab-${tab.value}` })),
    fallback: visible[0]?.value ?? '',
  });
  const open = visible.find((tab) => tab.value === strip.value);

  let body: ReactNode;
  if (access.loading) body = <Loader variant="page" />;
  else if (access.error) body = <QueryState loading={false} error={access.error} testId={`${id}-access`} />;
  else if (open)
    body = (
      <>
        <DuncitTabs {...strip} idPrefix={id} variant="scrollable" aria-label={t(copy.title)} />
        <Box {...tabPanelProps(id, open.value)}>
          <DuncitErrorBoundary logger={logger} surface="portal" scope="page" resetKey={open.value}>
            {open.render(access)}
          </DuncitErrorBoundary>
        </Box>
      </>
    );
  else
    body = (
      <Alert severity="warning" data-testid={`${id}-no-access`}>
        {t('analytics.clickstream.state.noAccess')}
      </Alert>
    );

  return (
    <Stack spacing={2} data-testid={id}>
      <PageHeader title={t(copy.title)} subtitle={t(copy.subtitle)} actions={actions} />
      <Alert severity="info">{t(copy.note)}</Alert>
      {body}
    </Stack>
  );
}
