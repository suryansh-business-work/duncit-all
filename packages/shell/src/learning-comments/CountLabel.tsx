import { Box, Typography } from '@mui/material';
import { SCREEN_READER_ONLY } from './screenReaderOnly';

interface Props {
  count: number;
  /** The count in words ("3 likes"), which is what a screen reader reads. */
  spoken: string;
}

/** A small count beside an icon button: the number for the eye, the sentence for the ear. */
export default function CountLabel({ count, spoken }: Readonly<Props>) {
  return (
    <Typography variant="caption" component="span" sx={{ color: 'text.secondary', minWidth: (theme) => theme.spacing(2) }}>
      <span aria-hidden="true">{count}</span>
      <Box component="span" sx={SCREEN_READER_ONLY}>
        {spoken}
      </Box>
    </Typography>
  );
}
