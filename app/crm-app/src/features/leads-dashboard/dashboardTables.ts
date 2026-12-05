import type { BarRow } from '@/components/BarRows';
import { percentText } from '@/features/leads-funnel/funnelTiles';
import type { Translate } from '@/i18n/fallback';
import type { LeadsDashboardData } from './useLeadsDashboard';

/** The portal's two tables' rows, and their counts as the file's bars (one part per column). */

export interface StatRow {
  key: string;
  label: string;
  /** Each column: its words, the figure shown, and for a count the number itself (for the shared file). */
  stats: readonly { key: string; label: string; value: string; amount?: number }[];
}

type Column = 'total' | 'open' | 'won' | 'lost' | 'overdue';

const count = (t: Translate, key: Column, value: number) => ({
  key,
  label: t(`crmLeadsDash.column.${key}`),
  value: value.toLocaleString(),
  amount: value,
});

/** One row per lead type: how many, where they stand, the conversion and the average score. */
export function typeStatRows(t: Translate, dashboard: LeadsDashboardData): StatRow[] {
  return dashboard.by_type.map((row) => ({
    key: row.entity_type,
    label: t(`crmLeadsDash.type.${row.entity_type}`),
    stats: [
      count(t, 'total', row.total),
      count(t, 'open', row.open),
      count(t, 'won', row.won),
      count(t, 'lost', row.lost),
      {
        key: 'conversion',
        label: t('crmLeadsDash.column.conversion'),
        value: percentText(t, row.conversion_rate),
      },
      {
        key: 'avgQuality',
        label: t('crmLeadsDash.column.avgQuality'),
        value:
          typeof row.avg_quality_score === 'number'
            ? String(row.avg_quality_score)
            : t('crmFunnel.common.noValue'),
      },
    ],
  }));
}

/** The CRM team members with the most leads. */
export function ownerStatRows(t: Translate, dashboard: LeadsDashboardData): StatRow[] {
  return dashboard.owners.map((owner) => ({
    key: owner.id,
    label: owner.name,
    stats: [
      count(t, 'total', owner.total),
      count(t, 'open', owner.open),
      count(t, 'won', owner.won),
      count(t, 'overdue', owner.overdue),
    ],
  }));
}

/** A table's counts as bars for the shared file: the row, then each count column as its own part. */
export function statBars(rows: readonly StatRow[]): BarRow[] {
  return rows.map((row) => ({
    key: row.key,
    label: row.label,
    description: row.label,
    segments: row.stats.flatMap((stat) =>
      stat.amount === undefined ? [] : [{ key: stat.key, value: stat.amount, color: '$muted' }],
    ),
  }));
}
