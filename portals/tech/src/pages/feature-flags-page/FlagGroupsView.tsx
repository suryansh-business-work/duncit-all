import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { QUERY, type FeatureFlagRow } from './queries';
import { groupFlags } from './flag-groups';
import FlagGroupCard from './FlagGroupCard';
import FlagChildRow from './FlagChildRow';

interface Props {
  onToggle: (flag: FeatureFlagRow) => void;
  onEdit: (flag: FeatureFlagRow) => void;
}

/** Every flag arranged by group: one card per product area, loose flags last. */
export default function FlagGroupsView({ onToggle, onEdit }: Readonly<Props>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const { data, loading, error, refetch } = useQuery<{ featureFlags: FeatureFlagRow[] }>(QUERY, {
    fetchPolicy: 'cache-and-network',
  });
  const grouped = useMemo(() => groupFlags(data?.featureFlags ?? [], search), [data, search]);
  const searching = search.trim().length > 0;

  if (loading && !data) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress aria-label={t('shell.nav.featureFlags')} />
      </Box>
    );
  }
  if (error && !data) {
    return (
      <Alert
        severity="error"
        action={<DuncitButton onClick={() => refetch()}>{t('shell.common.retry')}</DuncitButton>}
      >
        {t('tech.featureFlags.loadFailed')}
      </Alert>
    );
  }

  const nothing = grouped.groups.length === 0 && grouped.loose.length === 0;
  return (
    <Stack spacing={2}>
      <TextField
        size="small"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('tech.featureFlags.searchFlags')}
        slotProps={{
          htmlInput: { 'aria-label': t('tech.featureFlags.searchFlags') },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          },
        }}
      />
      {nothing ? (
        <Typography role="status" sx={{ color: 'text.secondary', py: 4, textAlign: 'center' }}>
          {t('tech.featureFlags.noMatches')}
        </Typography>
      ) : null}
      {grouped.groups.map((item) => (
        // Keyed on `searching` too: starting a search opens every card that
        // matched, and clearing it folds them back.
        <FlagGroupCard
          key={`${item.group.id}-${searching}`}
          item={item}
          expanded={searching}
          onToggle={onToggle}
          onEdit={onEdit}
        />
      ))}
      {grouped.loose.length > 0 ? (
        <Paper variant="outlined" sx={{ px: 2, pt: 2 }} data-testid="flag-group-loose">
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
            {t('tech.featureFlags.otherFlags')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', pb: 1 }}>
            {t('tech.featureFlags.otherFlagsHint')}
          </Typography>
          {grouped.loose.map((flag) => (
            <FlagChildRow key={flag.id} flag={flag} onToggle={onToggle} onEdit={onEdit} />
          ))}
        </Paper>
      ) : null}
    </Stack>
  );
}
