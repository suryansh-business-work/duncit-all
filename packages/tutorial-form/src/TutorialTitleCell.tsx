import { Avatar, Box, Stack, Typography } from '@mui/material';
import OndemandVideoIcon from '@mui/icons-material/OndemandVideo';
import type { Tutorial } from '@duncit/gql-types';

/** A Learning in a table row: its cover (or a video glyph), its title and the first line of its description. */
export default function TutorialTitleCell({ row }: Readonly<{ row: Pick<Tutorial, 'title' | 'description' | 'thumbnail_url'> }>) {
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Avatar variant="rounded" src={row.thumbnail_url || undefined} alt="" sx={{ width: 36, height: 48 }}>
        <OndemandVideoIcon fontSize="small" />
      </Avatar>
      <Box sx={{ minWidth: 0, lineHeight: 1.2 }}>
        <Typography variant="body2" noWrap component="div" sx={{ fontWeight: 600 }}>
          {row.title}
        </Typography>
        <Typography variant="caption" noWrap component="div" sx={{ color: 'text.secondary' }}>
          {row.description}
        </Typography>
      </Box>
    </Stack>
  );
}
