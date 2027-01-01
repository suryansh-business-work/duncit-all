import { Box, Typography } from '@mui/material';
import { renderSuperCategoryMark } from './app-header/superCategoryIcon';

/** A small surface pill at a photo's top-left: the category's own icon and its
 * name. Native twin: ImagePill. */
export default function CategoryPill({ label, icon }: Readonly<{ label: string; icon?: string | null }>) {
  return (
    <Box
      sx={{
        position: 'absolute',
        top: 8,
        left: 8,
        maxWidth: 'calc(100% - 16px)',
        height: 32,
        px: 1.5,
        gap: 0.5,
        display: 'inline-flex',
        alignItems: 'center',
        borderRadius: 999,
        bgcolor: 'background.paper',
        color: 'text.primary',
      }}
    >
      <Box component="span" sx={{ display: 'inline-flex', color: 'accent.main' }}>
        {renderSuperCategoryMark(icon, 20)}
      </Box>
      <Typography component="span" noWrap sx={{ fontSize: 12, fontWeight: 600, lineHeight: 1 }}>
        {label}
      </Typography>
    </Box>
  );
}
