import { csvText } from '@duncit/utils';

import type { Kpi } from '@/components/KpiGrid';
import type { BarRow } from '@/components/BarRows';
import type { Translate } from '@/i18n/fallback';

/** A dashboard section as the file lists it: its title and either single numbers or counted bars. */
export type CsvSection =
  | { title: string; kpis: readonly Pick<Kpi, 'label' | 'value'>[] }
  | { title: string; bars: readonly BarRow[]; names: Readonly<Record<string, string>> };

type Line = readonly [section: string, item: string, series: string, value: string | number];

function linesOf(section: CsvSection): Line[] {
  if ('kpis' in section) {
    return section.kpis.map((kpi): Line => [section.title, kpi.label, '', kpi.value]);
  }
  return section.bars.flatMap((row) =>
    row.segments.map((segment): Line => [
      section.title,
      row.label,
      section.names[segment.key] ?? '',
      segment.value,
    ]),
  );
}

/**
 * The dashboard's numbers as they stand on screen, as a CSV: one line per
 * number, under the section and the range it was read for.
 */
export function dashboardCsv(t: Translate, range: string, sections: readonly CsvSection[]): string {
  const headers = [
    t('crmApp.dashboard.csv.range'),
    t('crmApp.dashboard.csv.section'),
    t('crmApp.dashboard.csv.item'),
    t('crmApp.dashboard.csv.leadType'),
    t('crmApp.dashboard.csv.value'),
  ];
  return csvText(
    headers,
    sections.flatMap(linesOf).map((line) => [range, ...line]),
  );
}
