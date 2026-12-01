import type { WaCodeView } from '@duncit/utils';

import { ToneChip } from '@/components/ToneChip';
import { useTranslation } from '@/hooks/useTranslation';

/** A server code as a chip, in its own words and tone. */
export function CodeChip({ view, testID }: Readonly<{ view: WaCodeView; testID?: string }>) {
  const { t } = useTranslation();
  return <ToneChip label={t(view.labelKey)} tone={view.tone} testID={testID} />;
}
