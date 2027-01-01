import { Box, CircularProgress, InputBase, Stack, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import { DuncitButton } from '@duncit/buttons';
import { roleLabelKey } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import HistoryRow from './HistoryRow';
import type { ConversationItem } from './queries';

interface Props {
  items: ConversationItem[];
  loading: boolean;
  hasMore: boolean;
  activeId: string | null;
  search: string;
  onSearch: (value: string) => void;
  onOpen: (id: string) => void;
  onDelete: (item: ConversationItem) => void;
  onMore: () => void;
}

/** The chats tab: the search box, then one card per conversation. */
export default function HistoryChats({ items, loading, hasMore, activeId, search, onSearch, onOpen, onDelete, onMore }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (
    <Stack sx={{ gap: 1.5 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, px: 2, minHeight: 48, borderRadius: '99px', bgcolor: 'background.paper', border: 1, borderColor: 'divider', '&:focus-within': { borderColor: 'primary.main' } }}>
        <SearchIcon aria-hidden="true" fontSize="small" sx={{ color: 'text.secondary' }} />
        <InputBase fullWidth value={search} onChange={(e) => onSearch(e.target.value)} placeholder={t('askDuncit.history.search')} inputProps={{ 'aria-label': t('askDuncit.history.search') }} />
      </Stack>
      {loading && !items.length && <CircularProgress size={20} sx={{ mx: 'auto', my: 2 }} aria-label={t('askDuncit.loading')} />}
      {!loading && !items.length && (
        <Typography variant="body2" sx={{ color: 'text.secondary', py: 1 }}>
          {t('askDuncit.history.empty')}
        </Typography>
      )}
      <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0, gap: 1 }}>
        {items.map((item) => (
          <HistoryRow
            key={item.id}
            chat
            title={item.title || t('askDuncit.history.untitled')}
            detail={`${t(roleLabelKey(item.role_key))}${item.last_message_at ? ` · ${formatDateTime(item.last_message_at)}` : ''}`}
            current={item.id === activeId}
            removeLabel={t('askDuncit.history.delete')}
            onOpen={() => onOpen(item.id)}
            onRemove={() => onDelete(item)}
          />
        ))}
      </Stack>
      {hasMore && (
        <Box sx={{ textAlign: 'center' }}>
          <DuncitButton size="small" onClick={onMore}>
            {t('askDuncit.history.more')}
          </DuncitButton>
        </Box>
      )}
    </Stack>
  );
}
