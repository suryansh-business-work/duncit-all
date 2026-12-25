import { useCallback, useEffect, useId, useMemo, useState, type KeyboardEvent, type RefObject } from 'react';
import { Box, DialogContent, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import type { SearchItem } from '../../types';
import { SearchBody } from './SearchBody';
import { SearchBox } from './SearchBox';
import { flatten } from './sections';
import type { SearchMode } from './types';
import { useActiveOption } from './useActiveOption';
import { useAiSearch } from './useAiSearch';
import { useExtraSearch } from './useExtraSearch';
import { useOpenResult } from './useOpenResult';
import { usePortalDirectory } from './usePortalDirectory';
import { useRecordSearch } from './useRecordSearch';
import { useSearchSections } from './useSearchSections';

export interface SearchPanelProps {
  open: boolean;
  onClose: () => void;
  onOpened?: () => void;
  items: SearchItem[];
  rank?: (items: SearchItem[], query: string) => SearchItem[];
  currentPortal?: string;
  /** Given the box so the dialog can focus it once it has opened. */
  inputRef: RefObject<HTMLInputElement | null>;
}

/** The box, the list and everything that drives them. Sits inside the dialog's error boundary. */
export function SearchPanel({ open, onClose, onOpened, items, rank, currentPortal, inputRef }: Readonly<SearchPanelProps>) {
  const { t } = useTranslation();
  const listId = useId();
  const [mode, setMode] = useState<SearchMode>('search');
  const [text, setText] = useState('');
  const portals = usePortalDirectory(open);
  const records = useRecordSearch(text, open && mode === 'search');
  const ai = useAiSearch(open && mode === 'ai');
  const extra = useExtraSearch(text, open && mode === 'search');
  const sections = useSearchSections({ mode, text, items, rank, currentPortal, portals, records: records.result, ai: ai.result, extra: extra.section });
  const options = useMemo(() => flatten(sections), [sections]);
  const handleOpened = useCallback(() => {
    onClose();
    onOpened?.();
  }, [onClose, onOpened]);
  const openResult = useOpenResult(currentPortal, handleOpened);
  const { index, setIndex, onKeyDown } = useActiveOption(options, openResult);

  // A search starts blank every time it is opened, and the AI forgets its last question.
  const { reset } = ai;
  useEffect(() => {
    if (!open) {
      setText('');
      reset();
    }
  }, [open, reset]);

  const onBoxKey = useCallback(
    (event: KeyboardEvent) => {
      // In AI mode Enter sends the question; once an answer is showing for it, Enter opens the highlighted row instead.
      if (mode === 'ai' && event.key === 'Enter' && (text.trim() !== ai.asked || options.length === 0)) {
        event.preventDefault();
        ai.ask(text);
        return;
      }
      onKeyDown(event);
    },
    [ai, mode, onKeyDown, options.length, text]
  );

  return (
    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, p: 2 }}>
      <SearchBox
        mode={mode}
        onMode={setMode}
        text={text}
        onText={setText}
        onKeyDown={onBoxKey}
        inputRef={inputRef}
        listId={listId}
        activeId={options.length > 0 ? `${listId}-${index}` : undefined}
      />
      <Box sx={{ maxHeight: { sm: '60vh' }, overflowY: 'auto', mx: -1 }}>
        <SearchBody
          mode={mode}
          text={text}
          sections={sections}
          listId={listId}
          activeIndex={index}
          onOpen={openResult}
          onHover={setIndex}
          records={records}
          ai={ai}
          extra={extra}
        />
      </Box>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: { xs: 'none', sm: 'block' } }}>
        {t('shell.globalSearch.keyHint')}
      </Typography>
    </DialogContent>
  );
}
