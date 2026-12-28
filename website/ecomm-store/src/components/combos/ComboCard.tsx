import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Link, Stack, Typography } from '@mui/material';

import type { StoreCombo } from '../../graphql/combo-fields';
import { paths } from '../../lib/paths';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { ComboBuy } from './ComboBuy';
import { ComboItems } from './ComboItems';
import { ComboTray } from './ComboTray';

/** One set: its products, what it costs together, what that saves, and one button for all of it. Its picture and name open its page. */
export function ComboCard({ combo }: Readonly<{ combo: StoreCombo }>) {
  const [together, setTogether] = useState(false);
  const page = paths.combo(combo.slug);
  return (
    <Stack component="article" className="combo-card" data-together={together} sx={{ height: '100%', bgcolor: T.surface, borderRadius: `${T.radius.card}px`, overflow: 'hidden' }}>
      {/* The name below is the same link: one of them is enough for a keyboard and a screen reader. */}
      <Box component={RouterLink} to={page} tabIndex={-1} aria-hidden sx={{ display: 'block' }}>
        <ComboTray combo={combo} />
      </Box>
      <Stack sx={{ flexGrow: 1, p: { xs: '20px', md: '24px' }, gap: '10px' }}>
        <Typography variant="h3" sx={{ fontSize: '1.5rem' }}>
          <Link component={RouterLink} to={page} underline="hover">
            {combo.name}
          </Link>
        </Typography>
        {combo.description ? <Typography sx={{ color: T.muted }}>{combo.description}</Typography> : null}
        <ComboItems combo={combo} />
        <ComboBuy combo={combo} onAdded={setTogether} />
      </Stack>
    </Stack>
  );
}
