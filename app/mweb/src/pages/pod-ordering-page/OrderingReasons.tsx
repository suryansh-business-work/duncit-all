import { Box, Stack, Typography } from '@mui/material';

/** One list's rules, numbered: the strongest reason first. */
export default function OrderingReasons({ points }: Readonly<{ points: string[] }>) {
  return (
    <Stack component="ol" spacing={1.75} sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {points.map((point, index) => (
        <Stack component="li" key={point} direction="row" spacing={1.75} sx={{ alignItems: 'flex-start' }}>
          <Box
            aria-hidden
            sx={{
              width: 24,
              height: 24,
              flexShrink: 0,
              borderRadius: '50%',
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              display: 'grid',
              placeItems: 'center',
              typography: 'caption',
              fontWeight: 700,
            }}
          >
            {index + 1}
          </Box>
          <Typography variant="body2">{point}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}
