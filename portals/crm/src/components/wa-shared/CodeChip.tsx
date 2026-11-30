import { Chip } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { WaCodeView } from '@duncit/utils';

interface Props {
  /** The word and tone of a server code, from the shared `wa…View` helpers. */
  view: WaCodeView;
  variant?: 'filled' | 'outlined';
}

/** A server code as a small chip: the word says it, the colour only repeats it. */
export default function CodeChip({ view, variant = 'filled' }: Readonly<Props>) {
  const { t } = useTranslation();
  return <Chip size="small" variant={variant} color={view.tone} label={t(view.labelKey)} />;
}
