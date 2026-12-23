import { useMemo } from 'react';
import { Box, Stack, Switch, Typography } from '@mui/material';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import { DuncitIconButton } from '@duncit/buttons';
import { BANNER_THEMES, WEBSITE_BANNER_LIMITS } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { actionsColumn, type DuncitColumn } from '@duncit/table';
import { CopyButton } from '@duncit/ui';
import { ThemeSwatch } from './banner-look';
import type { BannerKind, BannerRow } from './queries';

const B = 'websiteApp.banners';
type Figure = 'impressions' | 'clicks' | 'link_clicks' | 'terms_clicks' | 'dismissals' | 'ctr';

interface Handlers {
  siteName: (site: string) => string;
  onEdit: (row: BannerRow) => void;
  onDelete: (row: BannerRow) => void;
  onToggle: (row: BannerRow, enabled: boolean) => void;
  onMove: (row: BannerRow, step: 1 | -1) => void;
}

/** One kind's table: its order, tracking id, words, websites and place, theme, whether it is live, and what was counted. */
export function useBannerColumns(kind: BannerKind, { siteName, onEdit, onDelete, onToggle, onMove }: Handlers) {
  const { t } = useTranslation();
  return useMemo<DuncitColumn<BannerRow>[]>(() => {
    const figure = (field: Figure, header: string): DuncitColumn<BannerRow> => ({
      field,
      headerName: t(`${B}.${header}`),
      type: 'number',
      width: 110,
      valueGetter: (row) => row.figures?.[field] ?? 0,
      cellRenderer: (row) => (field === 'ctr' ? t(`${B}.ctrValue`, { vars: { ctr: row.figures?.ctr ?? 0 } }) : (row.figures?.[field] ?? 0)),
    });
    const placement = (row: BannerRow) => {
      const pages = row.pages.length ? row.pages.join(', ') : t(`${B}.allPages`);
      return t(`${B}.placementValue`, { vars: { position: t(`${B}.position.${row.position}`), pages } });
    };
    const columns: (DuncitColumn<BannerRow> | null)[] = [
      {
        field: 'priority',
        headerName: t(`${B}.colPriority`),
        type: 'number',
        width: 150,
        cellRenderer: (row) => (
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <DuncitIconButton size="small" aria-label={t(`${B}.moveUp`, { vars: { name: row.name } })} disabled={row.priority >= WEBSITE_BANNER_LIMITS.priority} onClick={() => onMove(row, 1)}>
              <ArrowUpwardIcon fontSize="small" />
            </DuncitIconButton>
            <span>{row.priority}</span>
            <DuncitIconButton size="small" aria-label={t(`${B}.moveDown`, { vars: { name: row.name } })} disabled={row.priority <= 0} onClick={() => onMove(row, -1)}>
              <ArrowDownwardIcon fontSize="small" />
            </DuncitIconButton>
          </Stack>
        ),
      },
      {
        field: 'track_id',
        headerName: t(`${B}.colTrackId`),
        type: 'text',
        width: 170,
        cellRenderer: (row) => (
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
              {row.track_id}
            </Typography>
            <CopyButton text={row.track_id} label={t(`${B}.copyTrackId`, { vars: { name: row.name } })} doneMessage={t(`${B}.copied`)} failedMessage={t(`${B}.copyFailed`)} />
          </Stack>
        ),
      },
      {
        field: 'name',
        headerName: t(`${B}.colBanner`),
        type: 'text',
        flex: 1,
        minWidth: 240,
        valueGetter: (row) => `${row.name} ${row.text} ${row.heading}`,
        cellRenderer: (row) => (
          <Box sx={{ minWidth: 0, lineHeight: 1.2 }}>
            <Typography variant="body2" noWrap component="div" sx={{ fontWeight: 600 }}>
              {row.name}
            </Typography>
            <Typography variant="caption" noWrap component="div" sx={{ color: 'text.secondary' }}>
              {kind === 'STRIP' ? row.text : row.heading || row.image_alt}
            </Typography>
          </Box>
        ),
      },
      { field: 'sites', headerName: t(`${B}.colWebsites`), type: 'text', width: 200, valueGetter: (row) => row.sites.map(siteName).join(', ') },
      kind === 'PAGE' ? { field: 'pages', headerName: t(`${B}.colPlacement`), type: 'text', width: 240, valueGetter: placement } : null,
      {
        field: 'theme',
        headerName: t(`${B}.colTheme`),
        type: 'enum',
        options: BANNER_THEMES.map((value) => ({ value, label: t(`${B}.theme.${value}`) })),
        width: 180,
        cellRenderer: (row) => (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <ThemeSwatch theme={row.theme} />
            <span>{t(`${B}.theme.${row.theme}`)}</span>
          </Stack>
        ),
      },
      {
        field: 'enabled',
        headerName: t(`${B}.colLive`),
        type: 'boolean',
        width: 100,
        cellRenderer: (row) => (
          <Switch checked={row.enabled} onChange={(event) => onToggle(row, event.target.checked)} slotProps={{ input: { 'aria-label': t(`${B}.liveLabel`, { vars: { name: row.name } }) } }} />
        ),
      },
      figure('impressions', 'colImpressions'),
      figure('clicks', 'colClicks'),
      figure('link_clicks', 'colLinkClicks'),
      kind === 'STRIP' ? figure('terms_clicks', 'colTermsClicks') : null,
      figure('dismissals', 'colDismissals'),
      figure('ctr', 'colCtr'),
      actionsColumn<BannerRow>({
        headerName: t('shell.common.actions'),
        onEdit,
        onDelete,
        edit: { ariaLabel: (row) => t(`${B}.editBanner`, { vars: { name: row.name } }) },
        delete: { ariaLabel: (row) => t(`${B}.deleteBanner`, { vars: { name: row.name } }) },
      }),
    ];
    return columns.filter((column): column is DuncitColumn<BannerRow> => column !== null);
  }, [t, kind, siteName, onEdit, onDelete, onToggle, onMove]);
}
