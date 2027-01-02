import { Box, InputBase } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { spacing } from '@duncit/auth-tokens';
import { DuncitIconButton } from '@duncit/buttons';
import { RADIUS } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  query: string;
  onChange: (value: string) => void;
}

/** The filled search field under the header; an X clears what was typed. */
export default function ShopSearch({ query, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box
      data-testid="shop-search"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
        height: 48,
        mx: `${spacing.screen}px`,
        mt: 0.5,
        mb: 0.5,
        px: 1.75,
        borderRadius: `${RADIUS.input}px`,
        bgcolor: 'action.hover',
        '&:focus-within': { outline: '2px solid', outlineColor: 'primary.main' },
      }}
    >
      <SearchRoundedIcon sx={{ fontSize: 22, color: 'text.secondary' }} />
      <InputBase
        fullWidth
        value={query}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('mweb.shop.searchHint')}
        inputProps={{ 'data-testid': 'shop-search-input', 'aria-label': t('mweb.shop.searchProducts') }}
        sx={{ fontSize: 15, fontWeight: query ? 700 : 500 }}
      />
      {query !== '' && (
        <DuncitIconButton
          data-testid="shop-search-clear"
          size="small"
          aria-label={t('mweb.shop.clearSearch')}
          onClick={() => onChange('')}
        >
          <CloseRoundedIcon sx={{ fontSize: 20 }} />
        </DuncitIconButton>
      )}
    </Box>
  );
}
