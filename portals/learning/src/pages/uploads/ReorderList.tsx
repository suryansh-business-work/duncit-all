import { useEffect, useRef, useState } from 'react';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import { Box, Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { PortalVideo } from './useLearningPlaylists';

/** Hidden from sight but read out: the standard screen-reader-only clip. */
const SCREEN_READER_ONLY = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;

interface Props {
  items: readonly PortalVideo[];
  onMove: (index: number, delta: -1 | 1) => void;
}

/**
 * A playlist's videos in play order, each with Up and Down buttons (the order
 * is changed by keyboard and by tap, with no dragging). After a move the focus
 * stays on the moved video's button and a polite message says where it went.
 */
export default function ReorderList({ items, onMove }: Readonly<Props>) {
  const { t } = useTranslation();
  const listRef = useRef<HTMLOListElement>(null);
  const focusRef = useRef<string | null>(null);
  const [message, setMessage] = useState('');

  // Runs once the parent has reordered the items: hands the focus back to the button that was pressed.
  useEffect(() => {
    const wanted = focusRef.current;
    focusRef.current = null;
    if (wanted) listRef.current?.querySelector<HTMLButtonElement>(`[data-move="${wanted}"]`)?.focus();
  }, [items]);

  const move = (item: PortalVideo, index: number, delta: -1 | 1) => {
    const landed = index + delta;
    const atEnd = delta === -1 ? landed === 0 : landed === items.length - 1;
    // At the end of the list that direction's button is disabled, so the focus goes to the opposite one.
    focusRef.current = `${item.id}:${atEnd ? -delta : delta}`;
    onMove(index, delta);
    setMessage(t('learning.uploads.reorderMoved', { vars: { title: item.title, position: landed + 1 } }));
  };

  return (
    <>
      <List ref={listRef} component="ol" disablePadding aria-label={t('learning.uploads.reorderTitle')}>
        {items.map((item, index) => (
          <ListItem
            key={item.id}
            divider
            secondaryAction={
              <Stack direction="row" spacing={0.5}>
                <DuncitIconButton
                  size="small"
                  disabled={index === 0}
                  aria-label={t('learning.uploads.moveUp', { vars: { title: item.title } })}
                  data-move={`${item.id}:-1`}
                  onClick={() => move(item, index, -1)}
                >
                  <ArrowUpwardIcon fontSize="small" />
                </DuncitIconButton>
                <DuncitIconButton
                  size="small"
                  disabled={index === items.length - 1}
                  aria-label={t('learning.uploads.moveDown', { vars: { title: item.title } })}
                  data-move={`${item.id}:1`}
                  onClick={() => move(item, index, 1)}
                >
                  <ArrowDownwardIcon fontSize="small" />
                </DuncitIconButton>
              </Stack>
            }
          >
            <Typography component="span" role="img" aria-label={t('learning.uploads.position', { vars: { position: index + 1 } })} sx={{ minWidth: (theme) => theme.spacing(4) }}>
              {index + 1}
            </Typography>
            <ListItemText primary={item.title} />
            <Chip size="small" variant="outlined" label={t(item.language === 'hi' ? 'learning.uploads.languageHindi' : 'learning.uploads.languageEnglish')} sx={{ mr: 12 }} />
          </ListItem>
        ))}
      </List>
      <Box role="status" aria-live="polite" sx={SCREEN_READER_ONLY}>
        {message}
      </Box>
    </>
  );
}
