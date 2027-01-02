import SearchIcon from '@mui/icons-material/Search';
import { DuncitIconButton } from '@duncit/buttons';

import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';

/** The px the field keeps free on its left for this button. */
export const SUBMIT_ROOM = 48;

/** The magnifier inside the search field's left end: it submits the search. */
/** In the header's slim pill the magnifier sits closer to the edge, and smaller. */
export function SearchSubmit({ compact = false }: Readonly<{ compact?: boolean }>) {
  const { t } = useStoreT();
  return (
    <DuncitIconButton
      type="submit"
      aria-label={t('ecommStore.search.submit')}
      sx={{
        position: 'absolute',
        left: compact ? 3 : 6,
        top: '50%',
        transform: 'translateY(-50%)',
        zIndex: 1,
        width: 44,
        height: 44,
        color: T.subtle,
        '& .MuiSvgIcon-root': { fontSize: compact ? '1.125rem' : '1.5rem' },
      }}
      data-testid="search-submit"
    >
      <SearchIcon />
    </DuncitIconButton>
  );
}
