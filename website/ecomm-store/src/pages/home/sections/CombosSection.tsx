import { ComboCard } from '../../../components/combos/ComboCard';
import { Rail } from '../../../components/rail';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import type { SectionProps } from './types';

/** COMBOS, "Better together": the live sets, each bought in one tap. */
export function CombosSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  if (section.combos.length === 0) return null;
  return (
    <Rail
      title={section.title || t('ecommStore.combos.title')}
      subtitle={section.subtitle}
      viewAll={paths.combos}
      cardWidth={{ xs: 300, md: 412 }}
      items={section.combos.map((combo) => ({ key: combo.id, node: <ComboCard combo={combo} /> }))}
    />
  );
}
