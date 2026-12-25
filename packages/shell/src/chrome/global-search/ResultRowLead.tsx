import { Box } from '@mui/material';
import PlayCircleOutlinedIcon from '@mui/icons-material/PlayCircleOutlined';

/** The picture at the start of a row that carries one; a play icon stands in until there is one. */
export function ResultRowLead({ thumbnailUrl }: Readonly<{ thumbnailUrl: string | null }>) {
  const size = { width: (theme: { spacing: (value: number) => string }) => theme.spacing(8), aspectRatio: '16 / 9', flexShrink: 0, borderRadius: 1 } as const;
  if (thumbnailUrl) {
    return <Box component="img" src={thumbnailUrl} alt="" loading="lazy" data-testid="result-thumbnail" sx={{ ...size, objectFit: 'cover' }} />;
  }
  return (
    <Box sx={{ ...size, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.hover', color: 'text.secondary' }} aria-hidden>
      <PlayCircleOutlinedIcon fontSize="small" />
    </Box>
  );
}
