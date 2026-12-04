import { Chip } from '@mui/material';
import { TONE_CHIP_COLOR, type FulfilmentTone } from '@duncit/utils';

interface Props {
  label: string;
  tone: FulfilmentTone;
  testId?: string;
}

/** A small status chip in the desk's five tones. Native twin: brand-orders/ToneChip. */
export default function ToneChip({ label, tone, testId }: Readonly<Props>) {
  return <Chip size="small" label={label} color={TONE_CHIP_COLOR[tone]} data-testid={testId} />;
}
