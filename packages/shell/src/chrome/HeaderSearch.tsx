import { useCallback, useEffect, useMemo, useState } from 'react';
import { ButtonBase, Chip, Tooltip, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import type { AppNavItem, SearchItem } from '../types';
import { GlobalSearchDialog } from './global-search/GlobalSearchDialog';

/** Flattens the sidebar nav tree into search entries: every level deep, the menu path above each as its section. */
export function deriveSearchItems(nav: AppNavItem[], section?: string): SearchItem[] {
  return nav.flatMap((item) => {
    const children = item.children?.length ? deriveSearchItems(item.children, section ? `${section} › ${item.label}` : item.label) : [];
    if (!item.to) return children;
    return [{ label: item.label, to: item.to, section, ...(item.keywords ? { keywords: item.keywords } : {}) }, ...children];
  });
}

/** The shortcuts only start a search when the person is not already typing somewhere. */
const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** `HeaderSearchProps.rank`: the entries to list, best first, for a query. */
export type SearchRanker = (items: SearchItem[], query: string) => SearchItem[];

export interface HeaderSearchProps {
  /** Explicit search entries; derived from `nav` when omitted. */
  items?: SearchItem[];
  /** Nav tree to derive entries from when `items` isn't passed. */
  nav?: AppNavItem[];
  placeholder?: string;
  /** `field` is the header's search box; `icon` is the phone's search button. Both open the same search. */
  variant?: 'field' | 'icon';
  /** The always-mounted header instance owns the '/' and Ctrl+K shortcuts; the others opt out. */
  disableSlashShortcut?: boolean;
  /** Called when a result is opened. */
  onNavigated?: () => void;
  /** Orders and filters this console's pages in place of the default match (the Partner app's Studio search). */
  rank?: SearchRanker;
  /** `appConfig.key` of the console, so its own pages and records open without leaving it. */
  portalKey?: string;
}

/** The header's global search: a box that opens the search dialog (pages, records and AI across every console). */
export function HeaderSearch({ items, nav, placeholder, variant = 'field', disableSlashShortcut, onNavigated, rank, portalKey }: Readonly<HeaderSearchProps>) {
  const { t } = useTranslation();
  const label = placeholder ?? t('shell.chrome.search');
  const [open, setOpen] = useState(false);
  const entries = useMemo(() => (items?.length ? items : deriveSearchItems(nav ?? [])), [items, nav]);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (disableSlashShortcut) return;
    const onKey = (event: KeyboardEvent) => {
      const chord = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      if (event.key !== '/' && !chord) return;
      const target = event.target as HTMLElement | null;
      if (!chord && target && (TYPING_TAGS.has(target.tagName) || target.isContentEditable)) return;
      event.preventDefault();
      setOpen(true);
    };
    globalThis.window.addEventListener('keydown', onKey);
    return () => globalThis.window.removeEventListener('keydown', onKey);
  }, [disableSlashShortcut]);

  return (
    <>
      {variant === 'icon' ? (
        <Tooltip title={label}>
          <DuncitIconButton size="small" onClick={() => setOpen(true)} aria-label={t('shell.chrome.openSearch')} data-testid="shell-header-open-search">
            <SearchIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
      ) : (
        <ButtonBase
          onClick={() => setOpen(true)}
          aria-label={t('shell.chrome.openSearch')}
          aria-haspopup="dialog"
          data-testid="shell-header-search"
          sx={{
            width: '100%',
            maxWidth: 420,
            gap: 1,
            px: 1.5,
            py: 0.75,
            borderRadius: 1,
            border: 1,
            borderColor: 'divider',
            bgcolor: 'background.default',
            color: 'text.secondary',
            justifyContent: 'flex-start',
          }}
        >
          <SearchIcon fontSize="small" />
          <Typography variant="body2" noWrap sx={{ flex: 1, textAlign: 'start' }}>
            {label}
          </Typography>
          <Chip size="small" variant="outlined" label="/" aria-hidden />
        </ButtonBase>
      )}
      <GlobalSearchDialog open={open} onClose={close} onOpened={onNavigated} items={entries} rank={rank} currentPortal={portalKey} />
    </>
  );
}
