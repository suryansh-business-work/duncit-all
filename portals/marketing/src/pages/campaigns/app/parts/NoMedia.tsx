import { Box, Typography } from '@mui/material';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';

/** Where a picture will be, while there is none. */
export default function NoMedia({ text }: Readonly<{ text: string }>) {
  return (
    <Box sx={{ height: '100%', minHeight: (theme) => theme.spacing(24), display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 1, p: 2, bgcolor: 'action.hover', color: 'text.secondary' }}>
      <ImageOutlinedIcon aria-hidden />
      <Typography variant="body2" sx={{ textAlign: 'center' }}>
        {text}
      </Typography>
    </Box>
  );
}
