import { Box, Typography } from '@mui/material';
import EventIcon from '@mui/icons-material/EventOutlined';

/** A small surface pill over the card's image — the date and the category. */
const PILL_SX = {
  position: 'absolute',
  left: 8,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 0.5,
  px: 1.25,
  borderRadius: 999,
  bgcolor: 'background.paper',
  color: 'text.primary',
} as const;

/** The full date and time at a stacked card's image top-left; the photo is wide enough for all of it. */
export function PodDatePill({ text }: Readonly<{ text: string }>) {
  return (
    <Box sx={{ ...PILL_SX, top: 8, height: 26, maxWidth: 'calc(100% - 16px)' }}>
      <EventIcon sx={{ fontSize: 14, color: 'text.secondary', flex: '0 0 auto' }} />
      <Typography noWrap sx={{ fontSize: 11.5, fontWeight: 600, lineHeight: 1 }}>
        {text}
      </Typography>
    </Box>
  );
}

/** The pod's category at the image's bottom-left. */
export function PodCategoryPill({ label }: Readonly<{ label: string }>) {
  return (
    <Box sx={{ ...PILL_SX, bottom: 8, height: 24, maxWidth: 'calc(100% - 16px)' }}>
      <Typography noWrap sx={{ fontSize: 11, fontWeight: 600, lineHeight: 1 }}>
        {label}
      </Typography>
    </Box>
  );
}
