import { Box, Typography } from '@mui/material';

import { STORE_TOKENS as T } from '../theme/tokens';

/** A name and what there is to say about it, under a hairline. Rows sit inside one `<dl>`. */
export function FactRow({ name, text }: Readonly<{ name: string; text: string }>) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '240px minmax(0, 1fr)' }, columnGap: '24px', rowGap: '2px', borderTop: 1, borderColor: T.border, py: { xs: '14px', md: '18px' } }}>
      <Typography component="dt" sx={{ fontWeight: 600 }}>
        {name}
      </Typography>
      <Typography component="dd" sx={{ m: 0, color: T.muted }}>
        {text}
      </Typography>
    </Box>
  );
}
