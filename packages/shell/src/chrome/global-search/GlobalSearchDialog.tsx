import { useRef } from 'react';
import { Dialog, useMediaQuery, useTheme } from '@mui/material';
import { createLogger } from '@duncit/logs';
import { DuncitErrorBoundary } from '@duncit/ui';
import { useTranslation } from '../../i18n/useTranslation';
import type { SearchItem } from '../../types';
import { SearchPanel } from './SearchPanel';

/** `configureLogs` stamps the portal key on every row, so one logger serves all of them. */
const logger = createLogger('portal');

export interface GlobalSearchDialogProps {
  open: boolean;
  onClose: () => void;
  /** Called after a result was opened (the dialog has closed too). */
  onOpened?: () => void;
  /** This console's pages, every menu level deep. */
  items: SearchItem[];
  /** The caller's own ranking of this console's pages. */
  rank?: (items: SearchItem[], query: string) => SearchItem[];
  /** `appConfig.key` of the console the person is in. */
  currentPortal?: string;
}

/**
 * The header search: pages of every console the person can open, records found
 * by the server through each console's own lists, and an AI mode that takes a
 * question in plain words. One box, one list, arrows and Enter to open. A crash
 * inside it shows Retry / Report an Issue in the dialog, never in the page behind.
 */
export function GlobalSearchDialog({ open, onClose, onOpened, items, rank, currentPortal }: Readonly<GlobalSearchDialogProps>) {
  const { t } = useTranslation();
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen={fullScreen}
      fullWidth
      maxWidth="md"
      aria-label={t('shell.globalSearch.title')}
      data-testid="global-search-dialog"
      slotProps={{ transition: { onEntered: () => inputRef.current?.focus() }, paper: { sx: { mt: { sm: '8vh' }, alignSelf: { sm: 'flex-start' } } } }}
    >
      <DuncitErrorBoundary logger={logger} surface={currentPortal ?? 'portal'} resetKey={String(open)}>
        <SearchPanel open={open} onClose={onClose} onOpened={onOpened} items={items} rank={rank} currentPortal={currentPortal} inputRef={inputRef} />
      </DuncitErrorBoundary>
    </Dialog>
  );
}
