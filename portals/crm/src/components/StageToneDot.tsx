import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import type { CrmStageTone } from '@duncit/utils';
import { stageColours } from '../lib/stageTone';

/** A decorative dot in a lead stage's colour; the stage's name beside it carries the meaning. */
export default function StageToneDot({ tone }: Readonly<{ tone: CrmStageTone }>) {
  const theme = useTheme();
  return <Box aria-hidden component="span" sx={{ width: 10, height: 10, borderRadius: '50%', flexShrink: 0, bgcolor: stageColours(theme, tone).fill }} />;
}
