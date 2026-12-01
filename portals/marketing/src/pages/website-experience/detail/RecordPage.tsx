import { useCallback, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Box, Stack } from '@mui/material';
import { fireAndForget, logs } from '@duncit/logs';
import { useSetBreadcrumbs } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { Loader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { NoAccess } from '../ExperiencePage';
import { actionsFor, type Outcome } from '../lifecycle/actions';
import ScheduleDialog from '../lifecycle/ScheduleDialog';
import { useLifecycle, type Lifecycle } from '../lifecycle/useLifecycle';
import type { ExperienceRecord, ExperienceSystem } from '../system';
import { usePermissions, type Permissions } from '../useExperience';
import RecordHeader from './RecordHeader';

export interface PanelContext {
  lifecycle: Lifecycle;
  can: Permissions['can'];
}

interface Props<R extends ExperienceRecord, T extends string> {
  system: ExperienceSystem;
  eyebrow: string;
  backLabel: string;
  notFoundText: string;
  record: R | null | undefined;
  loading: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
  /** The tabs, what each person may open among them. */
  tabsOf: (can: Permissions['can']) => DuncitTabItem<T>[];
  fallback: T;
  panel: (tab: T, record: R, context: PanelContext) => ReactNode;
}

/** The frame of one record's page: its header and actions, and its tabs. */
export default function RecordPage<R extends ExperienceRecord, T extends string>(props: Readonly<Props<R, T>>) {
  const { system, eyebrow, backLabel, notFoundText, record, loading, error, refetch, tabsOf, fallback, panel } = props;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { known, can, error: permissionError } = usePermissions();
  const tabs = useTabParam<T>({ items: tabsOf(can), fallback });
  const { path, permissions, id } = system;

  const onDone = useCallback(
    (outcome: Outcome) => {
      if (outcome === 'DELETE') fireAndForget(Promise.resolve(navigate(path)), logs.portal.marketing, id, 'deleted');
      // A copy has a page of its own, and the record it was made from did not change.
      else if (outcome !== 'DUPLICATE') fireAndForget(refetch(), logs.portal.marketing, id, 'refetch');
    },
    [id, navigate, path, refetch],
  );
  const lifecycle = useLifecycle({ system, onDone, onReload: refetch });
  useSetBreadcrumbs(record ? [{ label: record.name }] : null);

  if (permissionError) return <Alert severity="error">{parseApiError(permissionError)}</Alert>;
  if (!known) return <Loader />;
  if (!can(permissions.view)) return <NoAccess />;
  return (
    <Box sx={{ p: 2 }} data-testid={`${id}-detail`}>
      <QueryGuard loading={loading && !record} error={record ? undefined : error} notFound={!record} notFoundText={notFoundText} notFoundSeverity="warning" loadingLabel={t('marketing.websiteExperience.loading')}>
        {() =>
          record && (
            <Stack spacing={2}>
              <RecordHeader
                record={record}
                eyebrow={eyebrow}
                backTo={path}
                backLabel={backLabel}
                actions={actionsFor(record, permissions, can)}
                busy={lifecycle.busy}
                onAction={(action) => fireAndForget(lifecycle.run(action, record), logs.portal.marketing, id, action)}
              />
              <DuncitTabs {...tabs} idPrefix={id} variant="scrollable" scrollButtons="auto" />
              <Box {...tabPanelProps(id, tabs.value)}>{panel(tabs.value, record, { lifecycle, can })}</Box>
              <ScheduleDialog system={system} lifecycle={lifecycle} />
            </Stack>
          )
        }
      </QueryGuard>
    </Box>
  );
}
