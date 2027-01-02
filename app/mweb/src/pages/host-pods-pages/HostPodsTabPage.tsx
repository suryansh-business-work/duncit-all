import { useState, type ReactNode } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { Badge, Box, CircularProgress, IconButton, Stack, Typography } from '@mui/material';
import FilterListRoundedIcon from '@mui/icons-material/FilterListRounded';
import AddIcon from '@mui/icons-material/Add';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTabs, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { HOST_POD_TABS, activeHostPodFilterCount, hostPodTab, type HostPodPage } from '@duncit/utils';
import HostPodActionsBridge from '../host-manage-page/HostPodActionsBridge';
import GroupLabel from '../host-manage-page/GroupLabel';
import RowGroup from '../host-manage-page/RowGroup';
import type { HostPodRowActions } from '../host-manage-page/hostPodRowActions';
import StudioSearchField from '../studio-options/StudioSearchField';
import StudioPageHeader from '../../components/StudioPageHeader';
import EmptyState from '../../components/EmptyState';
import { useTranslation } from '../../i18n/useTranslation';
import { useHostPodRowProps } from './useHostPodRowProps';
import HostPodFiltersSheet from './HostPodFiltersSheet';
import { useHostPodsTab } from './useHostPodsTab';
import { HOST_POD_COUNT_FIELDS, type HostPodsPageRow } from './queries';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface Props {
  page: HostPodPage;
  titleKey: string;
  testId: string;
  renderRow: (pod: HostPodsPageRow, actions: HostPodRowActions) => ReactNode;
  /** Shown above the tabs (the commission banner, the autosaved drafts). */
  before?: ReactNode;
  /** Requested and Draft Pods keep Create a Pod under the list, quietly. */
  createAtEnd?: boolean;
}

/** Create a Pod, full width: the primary action on top, or quietly under a list. */
function CreatePodButton({ testId, variant }: Readonly<{ testId: string; variant: 'contained' | 'outlined' }>) {
  const { t } = useTranslation();
  return (
    <DuncitButton
      component={RouterLink}
      to="/create-pod"
      variant={variant}
      color={variant === 'outlined' ? 'inherit' : 'primary'}
      size="large"
      fullWidth
      startIcon={<AddIcon />}
      data-testid={`${testId}-create`}
    >
      {t('mweb.hostManage.createAPod')}
    </DuncitButton>
  );
}

/** The tabs and list of one Host Studio pod page, inside the shared actions provider. */
function PodsTabBody({ page, testId, renderRow, before, createAtEnd }: Readonly<Omit<Props, 'titleKey'>>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const tabs = HOST_POD_TABS[page];
  const items: DuncitTabItem<string>[] = tabs.map((tab) => ({ value: tab.key, label: t(tab.labelKey), testId: `${testId}-tab-${tab.key}` }));
  const state = useTabParam({ items, fallback: tabs[0].key });
  const tab = hostPodTab(page, state.value);
  const list = useHostPodsTab(tab);
  const { rowProps, overlays } = useHostPodRowProps(list.reload);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount = activeHostPodFilterCount(list.filters);
  const counted = items.map((item) => {
    const field = HOST_POD_COUNT_FIELDS.find((name) => name === item.value);
    const total = field ? list.counts?.[field]?.total : undefined;
    return typeof total === 'number' ? { ...item, label: `${item.label} (${total})` } : item;
  });

  let body: ReactNode;
  if (list.loading) {
    body = (
      <Stack sx={{ alignItems: 'center', py: 4 }} data-testid={`${testId}-loading`}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} size={22} />
      </Stack>
    );
  } else if (list.errorMessage) {
    body = (
      <EmptyState
        testId={`${testId}-error`}
        icon={<ErrorOutlineRoundedIcon />}
        title={t('studioMenu.pods.loadFailed')}
        actionLabel={t('studioMenu.pods.retry')}
        onAction={list.reload}
      />
    );
  } else if (list.rows.length === 0) {
    body = (
      <EmptyState
        testId={`${testId}-empty`}
        icon={<EventRoundedIcon />}
        title={t(tab.emptyKey)}
        actionLabel={t('studioMenu.pods.createFirst')}
        actionIcon={<AddIcon />}
        onAction={() => navigate('/create-pod')}
      />
    );
  } else {
    // One card per pod.
    body = list.rows.map((pod) => <RowGroup key={pod.id} rise={false}>{renderRow(pod, rowProps(pod))}</RowGroup>);
  }
  const listed = !list.loading && !list.errorMessage && list.rows.length > 0;
  // Empty offers to create one itself; with nothing to search or filter, neither is drawn.
  const empty = !list.loading && !list.errorMessage && list.rows.length === 0;
  const bare = empty && !list.search && filterCount === 0;

  return (
    <Stack spacing={2}>
      {createAtEnd || empty ? null : <CreatePodButton testId={testId} variant="contained" />}
      {before}
      {tabs.length > 1 ? (
        <DuncitTabs {...state} items={counted} idPrefix={testId} aria-label={t('studioMenu.pods.searchLabel')} searchable={false} />
      ) : (
        <GroupLabel text={t(tabs[0].labelKey)} />
      )}
      {bare ? null : (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Box sx={{ flex: 1, minWidth: 0, '& .MuiOutlinedInput-root': { borderRadius: 999, minHeight: 52, bgcolor: 'background.paper' } }}>
            <StudioSearchField
              value={list.search}
              onChange={list.setSearch}
              copy={{ label: t('studioMenu.pods.searchLabel'), placeholder: t('studioMenu.pods.searchLabel'), clear: t('studioMenu.search.clear'), testId: 'studio-search' }}
            />
          </Box>
          <IconButton
            aria-label={filterCount ? t('studioMenu.pods.filterCount', { vars: { count: filterCount } }) : t('studioMenu.pods.filter')}
            onClick={() => setFiltersOpen(true)}
            data-testid={`${testId}-filters`}
            sx={{ width: 52, height: 52, border: 1, borderColor: filterCount ? 'primary.main' : 'divider', bgcolor: filterCount ? 'primary.main' : 'background.paper', color: filterCount ? 'primary.contrastText' : 'text.primary', '&:hover': { bgcolor: filterCount ? 'primary.dark' : 'action.hover' } }}
          >
            <Badge badgeContent={filterCount} color="secondary">
              <FilterListRoundedIcon />
            </Badge>
          </IconButton>
        </Stack>
      )}
      {listed ? (
        <Stack spacing={1.5} sx={RISE_CHILDREN_SX}>
          {body}
        </Stack>
      ) : (
        <RowGroup>{body}</RowGroup>
      )}
      {list.hasMore && !list.loading ? (
        <DuncitButton variant="outlined" onClick={list.showMore} data-testid={`${testId}-more`}>
          {t('studioMenu.pods.showMore')}
        </DuncitButton>
      ) : null}
      {createAtEnd && !empty ? <CreatePodButton testId={testId} variant="outlined" /> : null}
      <HostPodFiltersSheet
        open={filtersOpen}
        initial={list.filters}
        onApply={(next) => {
          list.setFilters(next);
          setFiltersOpen(false);
        }}
        onClose={() => setFiltersOpen(false)}
      />
      {bare ? null : (
        <Typography sx={{ fontSize: 13, color: 'text.secondary', textAlign: 'center' }} data-testid={`${testId}-total`}>
          {t('studioMenu.pods.count', { vars: { count: list.total } })}
        </Typography>
      )}
      {overlays}
    </Stack>
  );
}

/**
 * One of the Host Studio's three pod pages (Your Pods, Requested Pods, Draft
 * Pods): back + title, Create a Pod as the one primary action, its tabs with
 * their server counts, a search, the rows and an empty state with one action.
 */
export default function HostPodsTabPage({ page, titleKey, testId, renderRow, before, createAtEnd = false }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} sx={{ maxWidth: 760, mx: 'auto', width: '100%', pb: 2 }} data-testid={testId}>
      <StudioPageHeader title={t(titleKey)} back />
      <HostPodActionsBridge>
        <PodsTabBody page={page} testId={testId} renderRow={renderRow} before={before} createAtEnd={createAtEnd} />
      </HostPodActionsBridge>
    </Stack>
  );
}
